/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra Whiteboard Selection AI Engine
 * Powers Ask to Drawing, Animate Drawing, Convert to Mind Map, and Convert to Notes
 * grounded strictly in selected Whiteboard object metadata and visual snapshots.
 */

export type SelectionAIAction = 'ask' | 'animate' | 'mindmap' | 'notes';

export interface SelectionAIRequest {
  action: SelectionAIAction;
  question?: string;
  imageDataUrl?: string;
  selectionSummary?: {
    itemCount?: number;
    bounds?: { x: number; y: number; width: number; height: number };
    texts?: string[];
    shapeTypes?: string[];
    strokeCount?: number;
    labels?: string[];
    svgTitles?: string[];
    scene3DTitles?: string[];
    scene3DParts?: string[];
  };
  subject?: string;
  actorRole?: string;
}

export interface SanitizedAnimatedSvgResult {
  valid: boolean;
  svg: string;
  reason?: string;
}

export interface RelatedTopicLink {
  title: string;
  query: string;
  url: string;
  source: string;
  snippet: string;
}

export type AICallFn = (opts: {
  prompt: string;
  systemInstruction: string;
  imageDataUrl?: string;
  jsonMode?: boolean;
  maxTokens?: number;
  temperature?: number;
  taskType?: string;
}) => Promise<{ text: string; providerUsed?: string; modelUsed?: string }>;

export type SearchCallFn = (query: string) => Promise<{
  sources?: Array<{ title?: string; url?: string; domain?: string; snippet?: string }>;
}>;

export function extractJsonObjectFromText(raw: string): any | null {
  if (!raw || typeof raw !== 'string') return null;
  let cleaned = raw.trim();
  if (cleaned.startsWith('```json')) {
    cleaned = cleaned.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
  } else if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```\s*/, '').replace(/```$/, '').trim();
  }
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

/**
 * Sanitizes an animated SVG while preserving safe declarative/CSS animations
 * (<animate>, <animateTransform>, <animateMotion>, <set>, <style>@keyframes)
 * and stripping scripts, foreignObject, iframe, event handlers, and javascript: URLs.
 */
export function sanitizeAnimatedSvg(rawSvg: string): SanitizedAnimatedSvgResult {
  if (!rawSvg || typeof rawSvg !== 'string') {
    return { valid: false, svg: '', reason: 'No SVG markup returned by the AI model.' };
  }

  let candidate = rawSvg.trim();
  const fenced = candidate.match(/```(?:svg|xml|html)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    candidate = fenced[1].trim();
  }

  const svgMatch = candidate.match(/<svg[\s\S]*?<\/svg>/i);
  let svg = svgMatch ? svgMatch[0] : candidate;

  if (!/^<svg[\s>]/i.test(svg)) {
    return { valid: false, svg: '', reason: 'Response did not contain a valid <svg> root element.' };
  }

  // Strip dangerous tags and handlers while keeping safe SVG animation elements and CSS keyframes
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
    .replace(/(href|xlink:href)\s*=\s*["']\s*(?:javascript:|data:text\/html)[^"']*["']/gi, '');

  // Check for external URLs in CSS url(...) inside <style>
  svg = svg.replace(/url\(\s*['"]?\s*https?:\/\/[^)]+\)/gi, 'none');

  const hasSmilAnim = /<(?:animate|animateTransform|animateMotion|set)\b/i.test(svg);
  const hasCssAnim = /@keyframes\b/i.test(svg) && /animation(?:-name)?\s*:/i.test(svg);

  if (!hasSmilAnim && !hasCssAnim) {
    return {
      valid: false,
      svg: '',
      reason: 'Generated SVG lacked real looping animation directives (<animate>, <animateTransform>, <animateMotion>, or @keyframes).'
    };
  }

  if (!/xmlns=/i.test(svg)) {
    svg = svg.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  if (!/viewBox=/i.test(svg)) {
    svg = svg.replace(/^<svg/i, '<svg viewBox="0 0 600 400"');
  }

  return { valid: true, svg };
}

function buildSelectionContextText(req: SelectionAIRequest): string {
  const rawSummary = req.selectionSummary as any;
  if (typeof rawSummary === 'string') {
    return [
      `Selected items description: ${rawSummary}`,
      req.subject ? `Subject context: ${req.subject}` : '',
      req.imageDataUrl
        ? 'Visual snapshot attached: YES (inspect the cropped drawing image directly).'
        : 'Visual snapshot attached: NO (only structured metadata above is available — do NOT pretend to see pixels you cannot see).'
    ].filter(Boolean).join('\n');
  }
  const s = rawSummary || {};
  const parts: string[] = [];
  parts.push(`Selected objects count: ${s.itemCount ?? 'unknown'}`);
  if (s.bounds) {
    parts.push(
      `Canvas bounding box: x=${Math.round(s.bounds.x)}, y=${Math.round(s.bounds.y)}, w=${Math.round(s.bounds.width)}, h=${Math.round(s.bounds.height)}`
    );
  }
  if (s.shapeTypes && s.shapeTypes.length > 0) {
    parts.push(`Shape/diagram types: ${s.shapeTypes.join(', ')}`);
  }
  if (typeof s.strokeCount === 'number' && s.strokeCount > 0) {
    parts.push(`Freehand strokes included: ${s.strokeCount}`);
  }
  if (s.texts && s.texts.length > 0) {
    parts.push(`Extracted text/labels on board: ${s.texts.map((t: string) => `"${t}"`).join(' | ')}`);
  }
  if (s.svgTitles && s.svgTitles.length > 0) {
    parts.push(`Diagram titles: ${s.svgTitles.join(', ')}`);
  }
  if (s.scene3DTitles && s.scene3DTitles.length > 0) {
    parts.push(`3D models included: ${s.scene3DTitles.join(', ')}`);
  }
  if (s.scene3DParts && s.scene3DParts.length > 0) {
    parts.push(`3D model anatomical/structural parts: ${s.scene3DParts.slice(0, 20).join(', ')}`);
  }
  if (s.description) {
    parts.push(`Selection summary: ${s.description}`);
  }
  if (req.subject) {
    parts.push(`Subject context: ${req.subject}`);
  }
  parts.push(
    req.imageDataUrl
      ? 'Visual snapshot attached: YES (inspect the cropped drawing image directly).'
      : 'Visual snapshot attached: NO (only structured metadata above is available — do NOT pretend to see pixels you cannot see).'
  );
  return parts.join('\n');
}

export async function executeWhiteboardSelectionAction(
  body: SelectionAIRequest,
  deps: { callAI: AICallFn; runSearch: SearchCallFn }
): Promise<{ status: number; payload: Record<string, any> }> {
  const action = body.action;
  if (!action || !['ask', 'animate', 'mindmap', 'notes'].includes(action)) {
    return { status: 400, payload: { success: false, error: 'Unsupported selection AI action.' } };
  }

  const contextSummary = buildSelectionContextText(body);
  const hasImage = Boolean(body.imageDataUrl && body.imageDataUrl.startsWith('data:image/'));

  if (action === 'ask') {
    const question = String(body.question || '').trim() || 'Explain what this selected drawing or diagram shows, its key parts, and how it works.';
    const systemInstruction = `You are a rigorous educational tutor analyzing a specific cropped region of a classroom whiteboard.
Ground EVERY claim strictly in the attached visual snapshot (if provided) and the structured object metadata.
If an area is ambiguous or hand-drawn sketch strokes are unclear, say so honestly instead of guessing.
Return ONLY valid JSON matching:
{
  "answerMarkdown": "Clear, structured Markdown explanation answering the user's question directly, using headings/bullets where helpful.",
  "detectedSubject": "Subject area (e.g. Biology, Physics, Chemistry, Mathematics, General)",
  "searchQueries": ["2 to 4 concise web search queries for deeper reading on the exact concepts shown"]
}`;

    const prompt = `User Question: ${question}\n\nSelected Region Metadata:\n${contextSummary}`;
    const aiRes = await deps.callAI({
      systemInstruction,
      prompt,
      imageDataUrl: hasImage ? body.imageDataUrl : undefined,
      jsonMode: true,
      maxTokens: 4096,
      temperature: 0.25,
      taskType: 'general'
    });

    const parsed = extractJsonObjectFromText(aiRes.text);
    const answerMarkdown = String(parsed?.answerMarkdown || aiRes.text || '').trim();
    const rawQueries: string[] = Array.isArray(parsed?.searchQueries)
      ? parsed.searchQueries.map((q: any) => String(q || '').trim()).filter(Boolean).slice(0, 4)
      : [];

    if (rawQueries.length === 0) {
      const fallbackTopic =
        body.selectionSummary?.svgTitles?.[0] ||
        body.selectionSummary?.scene3DTitles?.[0] ||
        body.selectionSummary?.texts?.[0] ||
        question.slice(0, 80);
      if (fallbackTopic) rawQueries.push(fallbackTopic);
    }

    const relatedTopics: RelatedTopicLink[] = [];
    const seenUrls = new Set<string>();
    for (const q of rawQueries.slice(0, 3)) {
      try {
        const searchOut = await deps.runSearch(q);
        const sources = Array.isArray(searchOut?.sources) ? searchOut.sources : [];
        for (const src of sources.slice(0, 2)) {
          const url = String(src.url || '').trim();
          if (!url || seenUrls.has(url)) continue;
          seenUrls.add(url);
          relatedTopics.push({
            title: String(src.title || q),
            query: q,
            url,
            source: String(src.domain || 'Reference'),
            snippet: String(src.snippet || '').slice(0, 220)
          });
        }
      } catch {}
    }

    return {
      status: 200,
      payload: {
        success: true,
        action: 'ask',
        answerMarkdown,
        detectedSubject: parsed?.detectedSubject || body.subject || 'General',
        searchQueries: rawQueries,
        relatedTopics,
        providerUsed: aiRes.providerUsed || 'zai',
        modelUsed: aiRes.modelUsed || 'glm-4.6v-flash'
      }
    };
  }

  if (action === 'animate') {
    const systemInstruction = `You are an expert educational motion-graphics SVG engineer.
Analyze the selected drawing/diagram and create a genuinely looping, educational animated SVG (viewBox="0 0 600 400") that illustrates the drawing in motion or demonstrates its physical/biological process.
MANDATORY RULES:
1. Must be a self-contained <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400" width="100%" height="100%">...</svg>.
2. Must include REAL continuous looping animation using SVG SMIL tags (<animate>, <animateTransform>, <animateMotion> with repeatCount="indefinite") and/or CSS @keyframes inside a <style> block.
3. Preserve visual clarity: dark classroom slate canvas (#0f172a) with crisp rounded card border, readable labels, smooth paths, arrows, particles, oscillating/rotating/pulsing mechanisms matching the exact concept in the selection.
4. NEVER include <script>, <foreignObject>, on* attributes, or external URLs.
5. Return ONLY valid JSON:
{
  "title": "Short Animated Title",
  "caption": "One-sentence description of what the animation demonstrates",
  "canAnimate": true,
  "svg": "<svg xmlns=\\"http://www.w3.org/2000/svg\\" viewBox=\\"0 0 600 400\\">...</svg>"
}
If the selection has zero recognizable visual or textual content to animate, set "canAnimate": false and explain why in "caption".`;

    const prompt = `Create a smooth, looping educational animated SVG representing this whiteboard selection.\n${body.question ? `Animation focus requested: ${body.question}\n` : ''}\nSelection Details:\n${contextSummary}`;

    const aiRes = await deps.callAI({
      systemInstruction,
      prompt,
      imageDataUrl: hasImage ? body.imageDataUrl : undefined,
      jsonMode: true,
      maxTokens: 8192,
      temperature: 0.3,
      taskType: 'tool'
    });

    const parsed = extractJsonObjectFromText(aiRes.text);
    if (parsed && parsed.canAnimate === false) {
      return {
        status: 422,
        payload: {
          success: false,
          action: 'animate',
          error: String(parsed.caption || 'The selected items do not contain enough recognizable structure to animate reliably.')
        }
      };
    }

    const rawSvg = String(parsed?.svg || aiRes.text || '');
    const sanitized = sanitizeAnimatedSvg(rawSvg);
    if (!sanitized.valid) {
      return {
        status: 422,
        payload: {
          success: false,
          action: 'animate',
          error: sanitized.reason || 'Could not generate a valid animated SVG for this selection.'
        }
      };
    }

    return {
      status: 200,
      payload: {
        success: true,
        action: 'animate',
        title: String(parsed?.title || 'Animated Diagram'),
        caption: String(parsed?.caption || 'Looping visual simulation generated from selection.'),
        animationSvg: sanitized.svg,
        providerUsed: aiRes.providerUsed || 'zai',
        modelUsed: aiRes.modelUsed || 'glm-4.6v-flash'
      }
    };
  }

  if (action === 'mindmap') {
    const systemInstruction = `You are an elite visual concept-mapping & knowledge-graph architect.
Analyze the selected whiteboard drawing, notes, or diagram and extract a rich, hierarchical Mind Map.
Ground every node strictly in the selected visual/text content.
Return ONLY valid JSON:
{
  "title": "Mind Map Title",
  "centralTopic": "Short Central Concept (2-5 words)",
  "centralSubtitle": "Optional short tag (2-5 words)",
  "centralIcon": "Single relevant emoji e.g. 🧠",
  "centralShape": "capsule",
  "layout": "balanced",
  "palette": "vibrant",
  "connectorStyle": "organic",
  "branches": [
    {
      "title": "Branch Concept (2-4 words)",
      "summary": "Brief key fact (under 10 words)",
      "description": "Concise 1-sentence study explanation",
      "icon": "Single relevant emoji",
      "shape": "rounded | capsule | ellipse | diamond | hexagon | cloud | document",
      "color": "#38bdf8",
      "children": [
        { "title": "Sub-node (2-5 words)", "detail": "Concise detail", "icon": "📌", "shape": "capsule" }
      ]
    }
  ]
}
Include 3 to 7 main branches and 1 to 4 concise child nodes per branch. Use distinct legible hex colors (#38bdf8, #10b981, #f59e0b, #ec4899, #8b5cf6, #f43f5e, #06b6d4).`;

    const prompt = `Extract a clean, editable educational Mind Map from this whiteboard selection:\n${contextSummary}`;
    const aiRes = await deps.callAI({
      systemInstruction,
      prompt,
      imageDataUrl: hasImage ? body.imageDataUrl : undefined,
      jsonMode: true,
      maxTokens: 4096,
      temperature: 0.25,
      taskType: 'tool'
    });

    const parsed = extractJsonObjectFromText(aiRes.text);
    const branches = Array.isArray(parsed?.branches) ? parsed.branches : [];
    if (!parsed?.centralTopic || branches.length === 0) {
      return {
        status: 422,
        payload: {
          success: false,
          action: 'mindmap',
          error: 'Could not extract a structured mind map hierarchy from the selected items.'
        }
      };
    }

    return {
      status: 200,
      payload: {
        success: true,
        action: 'mindmap',
        title: String(parsed.title || parsed.centralTopic),
        centralTopic: String(parsed.centralTopic),
        centralSubtitle: parsed.centralSubtitle ? String(parsed.centralSubtitle) : undefined,
        centralIcon: parsed.centralIcon ? String(parsed.centralIcon) : undefined,
        centralShape: parsed.centralShape ? String(parsed.centralShape) : 'capsule',
        layout: parsed.layout ? String(parsed.layout) : 'balanced',
        palette: parsed.palette ? String(parsed.palette) : 'vibrant',
        connectorStyle: parsed.connectorStyle ? String(parsed.connectorStyle) : 'organic',
        branches,
        providerUsed: aiRes.providerUsed || 'zai',
        modelUsed: aiRes.modelUsed || 'glm-4.6v-flash'
      }
    };
  }

  // action === 'notes'
  const systemInstruction = `You are a meticulous academic study-notes synthesizer.
Inspect the selected whiteboard content (snapshot and metadata) and convert it into clean, structured, accurate study notes.
If any handwritten text or sketch elements are ambiguous, note them explicitly under "ambiguities" rather than inventing facts.
Return ONLY valid JSON:
{
  "title": "Clear Study Notes Title",
  "summary": "1-2 sentence executive summary grounded in the selection.",
  "sections": [
    {
      "heading": "Section Heading (e.g. Key Concepts, Components & Roles, Formulas, Process Steps, Key Takeaways)",
      "bullets": ["Concise, high-signal study point"]
    }
  ],
  "notesMarkdown": "Complete formatted Markdown study sheet",
  "ambiguities": ["Optional list of unclear/ambiguous regions if any"]
}`;

  const prompt = `Convert the selected whiteboard content into structured study notes:\n${contextSummary}`;
  const aiRes = await deps.callAI({
    systemInstruction,
    prompt,
    imageDataUrl: hasImage ? body.imageDataUrl : undefined,
    jsonMode: true,
    maxTokens: 4096,
    temperature: 0.25,
    taskType: 'general'
  });

  const parsed = extractJsonObjectFromText(aiRes.text);
  const title = String(parsed?.title || 'Whiteboard Study Notes');
  const summary = String(parsed?.summary || '');
  const sections = Array.isArray(parsed?.sections) ? parsed.sections : [];
  const ambiguities = Array.isArray(parsed?.ambiguities) ? parsed.ambiguities : [];
  const notesMarkdown =
    String(parsed?.notesMarkdown || '').trim() ||
    [
      `# ${title}`,
      summary ? `\n${summary}\n` : '',
      ...sections.map((sec: any) => `## ${sec.heading}\n${(sec.bullets || []).map((b: string) => `- ${b}`).join('\n')}`),
      ambiguities.length > 0 ? `\n## Unclear / Ambiguous Items\n${ambiguities.map((a: string) => `- ${a}`).join('\n')}` : ''
    ]
      .filter(Boolean)
      .join('\n\n');

  return {
    status: 200,
    payload: {
      success: true,
      action: 'notes',
      title,
      summary,
      sections,
      ambiguities,
      notesMarkdown,
      providerUsed: aiRes.providerUsed || 'zai',
      modelUsed: aiRes.modelUsed || 'glm-4.6v-flash'
    }
  };
}

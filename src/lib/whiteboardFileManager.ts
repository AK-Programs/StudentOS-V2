/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * StudentOS Whiteboard Multi-Slide Document Management
 * Handles saving, loading, validating, and exporting full multi-slide documents.
 */

import { Slide, ShapeObj, LineObj, StickyNoteObj } from '../components/Whiteboard2';
import { supabase } from './supabase';
import { getClientAuthHeaders } from './authSession';
import { renderSlideThumbnailSvg } from './whiteboardThumbnail';
export type { Slide, ShapeObj, LineObj, StickyNoteObj };

export const WHITEBOARD_FILE_FORMAT = 'studentos-whiteboard';
export const WHITEBOARD_FILE_VERSION = 1;
export const WHITEBOARD_FILE_EXTENSION = '.studentos-whiteboard';

export interface StudentOSWhiteboardDocument {
  format: 'studentos-whiteboard';
  version: number;
  fileName: string;
  createdAt: string;
  updatedAt: string;
  slideCount: number;
  metadata?: {
    app: string;
    version: string;
    description?: string;
  };
  slides: Slide[];
}

/**
 * Strips non-serializable properties (like HTMLImageElement) and returns pure JSON-safe slides
 */
export function serializeSlides(slides: Slide[]): Slide[] {
  return slides.map((sl, index) => ({
    id: sl.id ?? index + 1,
    name: sl.name || `Slide ${index + 1}`,
    ...(sl.backgroundColor ? { backgroundColor: sl.backgroundColor } : {}),
    ...(sl.backgroundPattern ? { backgroundPattern: sl.backgroundPattern } : {}),
    lines: (sl.lines || []).map((ln) => ({
      id: String(ln.id || Date.now()),
      tool: ln.tool,
      color: ln.color,
      brushSize: Number(ln.brushSize) || 4,
      points: Array.isArray(ln.points) ? ln.points.map(Number) : [],
      ...(typeof (ln as any).x === 'number' ? { x: (ln as any).x } : {}),
      ...(typeof (ln as any).y === 'number' ? { y: (ln as any).y } : {}),
      ...(ln.groupId ? { groupId: ln.groupId } : {}),
      isLocked: Boolean(ln.isLocked),
      ...(typeof ln.scaleX === 'number' ? { scaleX: ln.scaleX } : {}),
      ...(typeof ln.scaleY === 'number' ? { scaleY: ln.scaleY } : {}),
      ...(typeof ln.rotation === 'number' ? { rotation: ln.rotation } : {}),
      ...(typeof ln.tension === 'number' ? { tension: ln.tension } : {}),
      ...(Array.isArray(ln.pressures) && ln.pressures.length > 0
        ? { pressures: ln.pressures.map((p) => Number(p) || 0.5) }
        : {}),
    })),
    shapes: (sl.shapes || []).map((sh) => {
      const { imageObj, ...rest } = sh;
      return {
        ...rest,
        id: String(rest.id || Date.now()),
        type: rest.type,
        x: Number(rest.x) || 0,
        y: Number(rest.y) || 0,
        width: rest.width !== undefined ? Number(rest.width) : undefined,
        height: rest.height !== undefined ? Number(rest.height) : undefined,
        stroke: rest.stroke || '#ffffff',
        strokeWidth: Number(rest.strokeWidth) || 0,
        fill: rest.fill,
        radius: rest.radius !== undefined ? Number(rest.radius) : undefined,
        points: Array.isArray(rest.points) ? rest.points.map(Number) : undefined,
        text: rest.text,
        fontSize: rest.fontSize,
        svgRaw: rest.svgRaw,
        groupId: rest.groupId,
        isLocked: Boolean(rest.isLocked),
        ...(typeof rest.scaleX === 'number' ? { scaleX: rest.scaleX } : {}),
        ...(typeof rest.scaleY === 'number' ? { scaleY: rest.scaleY } : {}),
        ...(typeof rest.rotation === 'number' ? { rotation: rest.rotation } : {}),
        scene3D: rest.scene3D,
        rotX: rest.rotX,
        rotY: rest.rotY,
        zoom3D: rest.zoom3D,
        explode3D: rest.explode3D,
        showLabels3D: rest.showLabels3D,
        ...(rest.animationSvg ? { animationSvg: rest.animationSvg } : {}),
        ...(rest.animationTitle ? { animationTitle: rest.animationTitle } : {}),
        ...(typeof rest.isAnimated === 'boolean' ? { isAnimated: rest.isAnimated } : {}),
        ...(typeof rest.isPlaying === 'boolean' ? { isPlaying: rest.isPlaying } : {}),
      };
    }),
    stickies: (sl.stickies || []).map((st) => ({
      id: String(st.id || Date.now()),
      x: Number(st.x) || 0,
      y: Number(st.y) || 0,
      width: Number(st.width) || 160,
      height: Number(st.height) || 160,
      color: st.color || '#fef08a',
      text: String(st.text || ''),
    })),
  }));
}

/**
 * Creates and triggers browser download of the complete multi-slide Whiteboard document
 */
export function exportWhiteboardDocumentFile(fileName: string, slides: Slide[]): string {
  const cleanName = (fileName || 'My Whiteboard').trim().replace(/[/\\?%*:|"<>]/g, '-');
  const safeSlides = serializeSlides(slides);

  const doc: StudentOSWhiteboardDocument = {
    format: WHITEBOARD_FILE_FORMAT,
    version: WHITEBOARD_FILE_VERSION,
    fileName: cleanName,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    slideCount: safeSlides.length,
    metadata: {
      app: 'StudentOS Whiteboard',
      version: '2.4.0'
    },
    slides: safeSlides
  };

  const jsonStr = JSON.stringify(doc, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const filename = `${cleanName}${WHITEBOARD_FILE_EXTENSION}`;

  if (typeof (window as any).downloadAIVoice === 'function') {
    (window as any).downloadAIVoice(blob, filename);
  } else {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = reader.result as string;
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = filename;
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        if (a.parentNode) a.parentNode.removeChild(a);
      }, 500);
    };
    reader.readAsDataURL(blob);
  }

  return cleanName;
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
  document?: StudentOSWhiteboardDocument;
}

/**
 * Validates a loaded StudentOS Whiteboard file before restoring state
 */
export function validateAndParseWhiteboardFile(rawText: string): ValidationResult {
  if (!rawText || typeof rawText !== 'string') {
    return { valid: false, error: 'Unable to load this Whiteboard file: file is empty.' };
  }

  let parsed: any;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { valid: false, error: 'Unable to load this Whiteboard file: invalid JSON format.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, error: 'Unable to load this Whiteboard file.' };
  }

  // Format verification (Supports format header or legacy slides array)
  let rawSlides: any[] = [];
  let fileName = 'Imported Whiteboard';

  if (parsed.format === WHITEBOARD_FILE_FORMAT) {
    if (typeof parsed.version !== 'number' || parsed.version < 1) {
      return { valid: false, error: 'Unable to load this Whiteboard file: unsupported schema version.' };
    }
    if (!Array.isArray(parsed.slides) || parsed.slides.length === 0) {
      return { valid: false, error: 'Unable to load this Whiteboard file: no slides found in document.' };
    }
    rawSlides = parsed.slides;
    if (typeof parsed.fileName === 'string' && parsed.fileName.trim()) {
      fileName = parsed.fileName.trim();
    }
  } else if (Array.isArray(parsed)) {
    // Legacy slides array format
    rawSlides = parsed;
  } else if (Array.isArray(parsed.slides)) {
    rawSlides = parsed.slides;
  } else {
    return { valid: false, error: 'Unable to load this Whiteboard file.' };
  }

  // Deep validation of slides and inner objects
  const sanitizedSlides: Slide[] = [];

  for (let sIdx = 0; sIdx < rawSlides.length; sIdx++) {
    const sl = rawSlides[sIdx];
    if (!sl || typeof sl !== 'object') {
      return { valid: false, error: `Unable to load this Whiteboard file: slide ${sIdx + 1} is corrupted.` };
    }

    const slideLines: LineObj[] = [];
    if (Array.isArray(sl.lines)) {
      for (const ln of sl.lines) {
        if (ln && Array.isArray(ln.points) && ln.points.length >= 2) {
          slideLines.push({
            id: String(ln.id || `line_${Date.now()}_${Math.random()}`),
            tool: ln.tool || 'pen',
            color: String(ln.color || '#ffffff'),
            brushSize: Number(ln.brushSize) || 4,
            points: ln.points.map((p: any) => Number(p) || 0),
            ...(typeof ln.x === 'number' ? { x: ln.x } : {}),
            ...(typeof ln.y === 'number' ? { y: ln.y } : {}),
            ...(ln.groupId ? { groupId: String(ln.groupId) } : {}),
            ...(typeof ln.isLocked === 'boolean' ? { isLocked: ln.isLocked } : {}),
            ...(typeof ln.scaleX === 'number' ? { scaleX: ln.scaleX } : {}),
            ...(typeof ln.scaleY === 'number' ? { scaleY: ln.scaleY } : {}),
            ...(typeof ln.rotation === 'number' ? { rotation: ln.rotation } : {}),
            ...(typeof ln.tension === 'number' ? { tension: ln.tension } : {}),
            ...(Array.isArray(ln.pressures) && ln.pressures.length > 0
              ? { pressures: ln.pressures.map((p: any) => Math.max(0.08, Math.min(1, Number(p) || 0.5))) }
              : {}),
          });
        }
      }
    }

    const slideShapes: ShapeObj[] = [];
    if (Array.isArray(sl.shapes)) {
      for (const sh of sl.shapes) {
        if (sh && typeof sh === 'object' && sh.type) {
          slideShapes.push({
            id: String(sh.id || `shape_${Date.now()}_${Math.random()}`),
            type: sh.type,
            x: Number(sh.x) || 0,
            y: Number(sh.y) || 0,
            width: sh.width !== undefined ? Number(sh.width) : undefined,
            height: sh.height !== undefined ? Number(sh.height) : undefined,
            stroke: sh.stroke || '#38bdf8',
            strokeWidth: Number(sh.strokeWidth) || 0,
            fill: sh.fill,
            radius: sh.radius !== undefined ? Number(sh.radius) : undefined,
            points: Array.isArray(sh.points) ? sh.points.map((p: any) => Number(p) || 0) : undefined,
            text: sh.text ? String(sh.text) : undefined,
            fontSize: sh.fontSize ? Number(sh.fontSize) : undefined,
            svgRaw: sh.svgRaw ? String(sh.svgRaw) : undefined,
            ...(sh.groupId ? { groupId: String(sh.groupId) } : {}),
            ...(typeof sh.isLocked === 'boolean' ? { isLocked: sh.isLocked } : {}),
            ...(typeof sh.scaleX === 'number' ? { scaleX: sh.scaleX } : {}),
            ...(typeof sh.scaleY === 'number' ? { scaleY: sh.scaleY } : {}),
            ...(typeof sh.rotation === 'number' ? { rotation: sh.rotation } : {}),
            scene3D: sh.scene3D,
            rotX: sh.rotX,
            rotY: sh.rotY,
            zoom3D: sh.zoom3D,
            explode3D: sh.explode3D,
            showLabels3D: sh.showLabels3D,
            ...(sh.animationSvg ? { animationSvg: String(sh.animationSvg) } : {}),
            ...(sh.animationTitle ? { animationTitle: String(sh.animationTitle) } : {}),
            ...(typeof sh.isAnimated === 'boolean' ? { isAnimated: sh.isAnimated } : {}),
            ...(typeof sh.isPlaying === 'boolean' ? { isPlaying: sh.isPlaying } : {}),
          });
        }
      }
    }

    const slideStickies: StickyNoteObj[] = [];
    if (Array.isArray(sl.stickies)) {
      for (const st of sl.stickies) {
        if (st && typeof st === 'object') {
          slideStickies.push({
            id: String(st.id || `sticky_${Date.now()}_${Math.random()}`),
            x: Number(st.x) || 0,
            y: Number(st.y) || 0,
            width: Number(st.width) || 160,
            height: Number(st.height) || 160,
            color: st.color || '#fef08a',
            text: String(st.text || ''),
          });
        }
      }
    }

    sanitizedSlides.push({
      id: sl.id ?? sIdx + 1,
      name: sl.name ? String(sl.name) : `Slide ${sIdx + 1}`,
      ...(sl.backgroundColor ? { backgroundColor: String(sl.backgroundColor) } : {}),
      ...(sl.backgroundPattern ? { backgroundPattern: sl.backgroundPattern } : {}),
      lines: slideLines,
      shapes: slideShapes,
      stickies: slideStickies
    });
  }

  if (sanitizedSlides.length === 0) {
    return { valid: false, error: 'Unable to load this Whiteboard file: no valid slides found.' };
  }

  return {
    valid: true,
    document: {
      format: WHITEBOARD_FILE_FORMAT,
      version: parsed.version || 1,
      fileName,
      createdAt: parsed.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      slideCount: sanitizedSlides.length,
      slides: sanitizedSlides
    }
  };
}

/**
 * Opens browser print dialog to print or save all slides as a multi-page PDF document
 */
export function printAllSlidesAsPdf(
  slideDataUrls: { title: string; dataUrl: string }[],
  documentTitle = 'StudentOS Whiteboard'
) {
  const printWindow = window.open('', '_blank');
  if (!printWindow) return;

  const slidesHtml = slideDataUrls
    .map(
      (s, idx) => `
    <div class="slide-page">
      <div class="slide-header">
        <span class="slide-title">${documentTitle} — ${s.title || `Slide ${idx + 1}`}</span>
        <span class="slide-number">Page ${idx + 1} of ${slideDataUrls.length}</span>
      </div>
      <div class="slide-content">
        <img src="${s.dataUrl}" alt="Slide ${idx + 1}" />
      </div>
    </div>
  `
    )
    .join('\n');

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <title>${documentTitle} — PDF Export</title>
        <style>
          @page {
            size: landscape;
            margin: 0;
          }
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body {
            background: #090d16;
            color: #f8fafc;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            margin: 0;
            padding: 20px;
          }
          .slide-page {
            page-break-after: always;
            break-after: page;
            margin-bottom: 30px;
            background: #0f172a;
            border-radius: 12px;
            padding: 16px;
            box-shadow: 0 4px 20px rgba(0,0,0,0.5);
            display: flex;
            flex-direction: column;
            width: 100%;
            height: calc(100vh - 40px);
            max-height: 960px;
          }
          .slide-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            font-size: 13px;
            font-weight: 700;
            color: #94a3b8;
            margin-bottom: 12px;
            border-bottom: 1px solid rgba(255,255,255,0.1);
            padding-bottom: 6px;
          }
          .slide-title { color: #f8fafc; font-size: 14px; }
          .slide-number { font-family: monospace; font-size: 12px; }
          .slide-content {
            flex: 1;
            display: flex;
            align-items: center;
            justify-content: center;
            overflow: hidden;
            background: #020617;
            border-radius: 8px;
          }
          .slide-content img {
            max-width: 100%;
            max-height: 100%;
            object-fit: contain;
          }
          @media print {
            body { background: #fff; padding: 0; color: #000; }
            .slide-page {
              background: #fff;
              box-shadow: none;
              padding: 10mm;
              margin: 0;
              height: 100vh;
              page-break-after: always;
              break-after: page;
            }
            .slide-header {
              color: #475569;
              border-bottom: 1px solid #cbd5e1;
            }
            .slide-title { color: #0f172a; }
            .slide-content { background: #fff; }
          }
        </style>
      </head>
      <body>
        ${slidesHtml}
        <script>
          window.onload = function() {
            setTimeout(function() {
              window.print();
            }, 350);
          };
        </script>
      </body>
    </html>
  `);
  printWindow.document.close();
}

export interface CloudWhiteboardSummary {
  id: string;
  fileName: string;
  slideCount: number;
  userId: string;
  userName: string;
  schoolId: string;
  createdAt: string;
  updatedAt: string;
  revision?: number;
}

let cachedClientSessionId: string | null = null;
export function getWhiteboardClientSessionId(): string {
  if (cachedClientSessionId) return cachedClientSessionId;
  try {
    const existing = sessionStorage.getItem('veylentra_wb_session_id');
    if (existing) {
      cachedClientSessionId = existing;
      return existing;
    }
    const created = `wbs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem('veylentra_wb_session_id', created);
    cachedClientSessionId = created;
    return created;
  } catch {
    cachedClientSessionId = `wbs_${Date.now().toString(36)}`;
    return cachedClientSessionId;
  }
}

/**
 * Renders any slide into a high-res PNG data URL via offscreen SVG rasterization
 * so multi-slide PDF exports contain each slide's real unique artwork.
 */
export async function renderSlideToExportDataUrl(
  slide: Slide,
  backgroundColor = '#0f172a',
  width = 1280,
  height = 800
): Promise<string> {
  const svgStr = renderSlideThumbnailSvg(slide, backgroundColor, width, height);
  const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgStr)}`;
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return svgDataUrl;
  }
  return await new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(svgDataUrl);
          return;
        }
        ctx.fillStyle = backgroundColor;
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(svgDataUrl);
      }
    };
    img.onerror = () => resolve(svgDataUrl);
    img.src = svgDataUrl;
  });
}

/**
 * Saves or updates a whiteboard document to StudentOS Server API & Supabase (preserving document ID).
 */
export async function saveWhiteboardToCloud(
  fileName: string,
  slides: Slide[],
  user?: { id?: string; name?: string; school_id?: string; role?: string },
  docId?: string,
  expectedUpdatedAt?: string,
  expectedRevision?: number
): Promise<{ success: boolean; document?: any; error?: string; conflict?: boolean; currentUpdatedAt?: string; currentRevision?: number }> {
  try {
    const safeSlides = serializeSlides(slides);
    const cleanTitle = (fileName || 'My Whiteboard').trim();
    const effectiveDocId = docId || 'wb_doc_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8);
    const nowIso = new Date().toISOString();
    const clientSessionId = getWhiteboardClientSessionId();

    const fullDocData: StudentOSWhiteboardDocument & { revision?: number; lastEditorSession?: string } = {
      format: WHITEBOARD_FILE_FORMAT,
      version: WHITEBOARD_FILE_VERSION,
      fileName: cleanTitle,
      createdAt: nowIso,
      updatedAt: nowIso,
      slideCount: safeSlides.length,
      revision: typeof expectedRevision === 'number' ? expectedRevision + 1 : 1,
      lastEditorSession: clientSessionId,
      metadata: {
        app: 'StudentOS Whiteboard',
        version: '3.1.0',
      },
      slides: safeSlides,
    };

    const authHeaders = await getClientAuthHeaders({ 'Content-Type': 'application/json' });
    let serverErrMsg = '';
    let serverStatus = 0;
    let conflictDetected = false;
    let conflictMeta: { currentUpdatedAt?: string; currentRevision?: number } = {};

    // 1. Authoritative authenticated backend API upsert (enforces ownership, school isolation, & read-back verification)
    try {
      const resp = await fetch('/api/whiteboard/documents', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          id: effectiveDocId,
          fileName: cleanTitle,
          slideCount: safeSlides.length,
          slides: safeSlides,
          userId: user?.id || 'usr_anonymous',
          userName: user?.name || 'StudentOS User',
          schoolId: user?.school_id || 'default_school',
          clientSessionId,
          ...(expectedUpdatedAt ? { expectedUpdatedAt } : {}),
          ...(typeof expectedRevision === 'number' ? { expectedRevision } : {}),
        }),
      });
      serverStatus = resp.status;
      const data = await resp.json().catch(() => null);
      if (resp.status === 409) {
        conflictDetected = true;
        serverErrMsg = data?.error || 'Newer cloud version exists.';
        conflictMeta = {
          currentUpdatedAt: data?.currentUpdatedAt,
          currentRevision: typeof data?.currentRevision === 'number' ? data.currentRevision : undefined,
        };
      } else if (resp.ok && data?.success && data?.document) {
        return { success: true, document: data.document };
      } else if (data?.error) {
        serverErrMsg = data.error;
      } else if (!resp.ok) {
        serverErrMsg = `Cloud save failed (HTTP ${resp.status}).`;
      }
    } catch (apiErr: any) {
      serverErrMsg = apiErr?.message || 'Network unavailable';
    }

    if (conflictDetected) {
      return { success: false, conflict: true, error: serverErrMsg, ...conflictMeta };
    }

    // Do not bypass explicit permission / validation failures from backend
    if (serverStatus === 400 || serverStatus === 401 || serverStatus === 403) {
      return {
        success: false,
        error: serverErrMsg || 'Cloud save rejected by server.',
      };
    }

    // 2. Fallback direct Supabase persistence when backend API is unreachable or returned 5xx
    let directSbSuccess = false;
    let directSbError = '';
    const ownerId = user?.id || 'usr_anonymous';
    const sbPayloads: Record<string, any>[] = [
      {
        id: effectiveDocId,
        title: cleanTitle,
        school_id: user?.school_id || 'default_school',
        owner_id: ownerId,
        document_data: fullDocData,
        schema_version: 2,
        updated_at: nowIso,
      },
      {
        id: effectiveDocId,
        title: cleanTitle,
        school_id: user?.school_id || 'default_school',
        owner_id: ownerId,
        document_data: fullDocData,
      },
    ];
    for (const payload of sbPayloads) {
      try {
        const { error: sbDocErr } = await supabase
          .from('whiteboard_documents')
          .upsert(payload);
        if (!sbDocErr) {
          const { data: verifiedRow, error: verifyErr } = await supabase
            .from('whiteboard_documents')
            .select('id')
            .eq('id', effectiveDocId)
            .maybeSingle();
          if (!verifyErr && verifiedRow?.id === effectiveDocId) {
            directSbSuccess = true;
            break;
          }
          directSbError = verifyErr?.message || 'Direct Supabase read-back did not confirm saved row.';
        } else {
          directSbError = sbDocErr.message;
          if (!/column|schema cache/i.test(sbDocErr.message || '')) break;
        }
      } catch (e: any) {
        directSbError = e?.message || 'Direct Supabase fallback failed';
      }
    }

    if (directSbSuccess) {
      return {
        success: true,
        document: {
          id: effectiveDocId,
          fileName: cleanTitle,
          slideCount: safeSlides.length,
          slides: safeSlides,
          userId: ownerId,
          userName: user?.name || 'StudentOS User',
          schoolId: user?.school_id || 'default_school',
          createdAt: nowIso,
          updatedAt: nowIso,
          revision: fullDocData.revision,
          lastEditorSession: clientSessionId,
        },
      };
    }

    return {
      success: false,
      error: serverErrMsg || directSbError || 'Failed to save whiteboard document to cloud.',
    };
  } catch (err: any) {
    console.error('[Cloud Save Error]:', err);
    return { success: false, error: err?.message || 'Cloud save failed' };
  }
}

/**
 * Lists cloud whiteboard documents scoped cleanly to the signed-in user (or school admin).
 */
export async function listCloudWhiteboards(
  user?: { id?: string; school_id?: string; role?: string }
): Promise<CloudWhiteboardSummary[]> {
  const combinedMap = new Map<string, CloudWhiteboardSummary>();
  const authHeaders = await getClientAuthHeaders();
  const isAdmin = user?.role === 'super_admin' || user?.role === 'admin';

  // 1. Authenticated server endpoint first (handles ownership & school filtering)
  try {
    const params = new URLSearchParams();
    if (user?.school_id) params.append('schoolId', user.school_id);
    if (user?.id) params.append('userId', user.id);
    if (user?.role) params.append('role', user.role);

    const resp = await fetch(`/api/whiteboard/documents?${params.toString()}`, {
      headers: authHeaders,
    });
    if (resp.ok) {
      const data = await resp.json();
      if (Array.isArray(data?.documents)) {
        data.documents.forEach((d: CloudWhiteboardSummary) => {
          combinedMap.set(d.id, d);
        });
      }
    }
  } catch (err) {
    console.error('[Cloud List API Error]:', err);
  }

  // 2. Direct Supabase query scoped strictly by owner unless admin
  try {
    let query = supabase
      .from('whiteboard_documents')
      .select('id, title, document_data, school_id, owner_id, created_at, updated_at');
    if (user?.id && !isAdmin) {
      query = query.eq('owner_id', user.id);
    }
    const { data: sbDocs } = await query;
    if (Array.isArray(sbDocs)) {
      sbDocs.forEach((d: any) => {
        if (!combinedMap.has(d.id)) {
          const slideCount = d.document_data?.slides?.length || d.document_data?.slideCount || 1;
          combinedMap.set(d.id, {
            id: d.id,
            fileName: d.title || d.fileName || 'Whiteboard Document',
            slideCount,
            userId: d.owner_id || '',
            userName: 'StudentOS User',
            schoolId: d.school_id || 'default_school',
            createdAt: d.created_at || new Date().toISOString(),
            updatedAt: d.updated_at || new Date().toISOString(),
          });
        }
      });
    }
  } catch {}

  const results = Array.from(combinedMap.values());
  results.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  return results;
}

/**
 * Fetches a complete whiteboard document from Cloud API / Supabase
 */
export async function loadCloudWhiteboard(id: string): Promise<{ success: boolean; document?: any; error?: string }> {
  const authHeaders = await getClientAuthHeaders();

  // 1. Server backend API first (enforces ownership + hydrates full slides)
  try {
    const resp = await fetch(`/api/whiteboard/documents/${encodeURIComponent(id)}`, {
      headers: authHeaders,
    });
    const data = await resp.json().catch(() => null);
    if (resp.ok && data?.success && data?.document) {
      return { success: true, document: data.document };
    }
    if (resp.status === 403 || resp.status === 401) {
      return { success: false, error: data?.error || 'You do not have permission to access this whiteboard.' };
    }
  } catch {}

  // 2. Direct Supabase table lookup (guarded by Supabase RLS)
  try {
    const { data: docRow, error } = await supabase
      .from('whiteboard_documents')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (!error && docRow?.document_data) {
      const docData = docRow.document_data;
      return {
        success: true,
        document: {
          id: docRow.id,
          fileName: docRow.title || docData.fileName || 'Whiteboard Document',
          slides: docData.slides || [],
          slideCount: docData.slideCount || docData.slides?.length || 1,
          userId: docRow.owner_id,
          schoolId: docRow.school_id,
          createdAt: docRow.created_at,
          updatedAt: docRow.updated_at,
          revision: Number(docRow.revision ?? docData.revision ?? 1),
        },
      };
    }
  } catch {}

  return { success: false, error: 'Failed to load cloud whiteboard.' };
}

/**
 * Deletes a whiteboard document from Cloud API & Supabase
 */
export async function deleteCloudWhiteboard(id: string): Promise<boolean> {
  let anySuccess = false;
  const authHeaders = await getClientAuthHeaders();

  try {
    const resp = await fetch(`/api/whiteboard/documents/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    const data = await resp.json().catch(() => null);
    if (resp.ok && data?.success) anySuccess = true;
  } catch {}

  try {
    const { error } = await supabase.from('whiteboard_documents').delete().eq('id', id);
    if (!error) anySuccess = true;
    await supabase.from('whiteboard_files').delete().eq('id', id);
  } catch {}

  return anySuccess;
}

/**
 * Recovery Snapshots: Stores resilient workspace backup in sessionStorage and localStorage
 */
const RECOVERY_STORAGE_KEY = 'studentos_wb_recovery_snapshot_v1';

export function saveWhiteboardRecoverySnapshot(slides: Slide[]): void {
  try {
    const serialized = JSON.stringify(serializeSlides(slides));
    sessionStorage.setItem(RECOVERY_STORAGE_KEY, serialized);
    localStorage.setItem(RECOVERY_STORAGE_KEY, serialized);
  } catch {}
}

export function getWhiteboardRecoverySnapshot(): Slide[] | null {
  try {
    const raw = sessionStorage.getItem(RECOVERY_STORAGE_KEY) || localStorage.getItem(RECOVERY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {}
  return null;
}

export function clearWhiteboardRecoverySnapshot(): void {
  try {
    sessionStorage.removeItem(RECOVERY_STORAGE_KEY);
    localStorage.removeItem(RECOVERY_STORAGE_KEY);
  } catch {}
}


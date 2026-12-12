/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra AR World — Real Hand-Focused Background Segmentation & Compositor
 *
 * Architecture:
 * - Combines MediaPipe ImageSegmenter (selfie_segmenter.tflite) foreground confidence mask
 *   with 21-landmark dilated hand hulls so ONLY tracked hands remain visible while room
 *   background, face, and clothing are cleanly suppressed.
 * - Supports 7 selectable backgrounds:
 *   1. original (raw live video, zero compositor overhead)
 *   2. solid_slate
 *   3. dark_studio
 *   4. light_studio
 *   5. soft_gradient
 *   6. custom_image (local browser object URL / image element, never uploaded)
 *   7. transparent_cutout
 * - Supports 3 quality modes ('performance', 'balanced', 'quality') + graceful landmark-hull fallback
 *   when ImageSegmenter is unavailable or disabled on low-power devices.
 * - Zero camera frames are ever uploaded or recorded.
 */

import { FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision';
import { HAND_CONNECTIONS, PALM_POLYGON_INDICES, type TrackedHandData } from './arHandTrackingEngine';
import type { ArBackgroundPreset, ArSegmentationQuality } from './arWorkspaceStore';

const SEGMENTER_WASM_CANDIDATES = [
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm',
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm',
];

const SELFIE_SEGMENTER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite';

let sharedSegmenterPromise: Promise<ImageSegmenter> | null = null;
let sharedSegmenterInstance: ImageSegmenter | null = null;

export async function loadSharedImageSegmenter(): Promise<ImageSegmenter> {
  if (sharedSegmenterInstance) return sharedSegmenterInstance;
  if (sharedSegmenterPromise) return sharedSegmenterPromise;

  sharedSegmenterPromise = (async () => {
    let lastError: unknown = null;
    for (const wasmBase of SEGMENTER_WASM_CANDIDATES) {
      try {
        const vision = await FilesetResolver.forVisionTasks(wasmBase);
        for (const delegate of ['GPU', 'CPU'] as const) {
          try {
            const segmenter = await ImageSegmenter.createFromOptions(vision, {
              baseOptions: {
                modelAssetPath: SELFIE_SEGMENTER_MODEL_URL,
                delegate,
              },
              runningMode: 'VIDEO',
              outputCategoryMask: false,
              outputConfidenceMasks: true,
            });
            sharedSegmenterInstance = segmenter;
            return segmenter;
          } catch (delegateErr) {
            lastError = delegateErr;
          }
        }
      } catch (wasmErr) {
        lastError = wasmErr;
      }
    }
    sharedSegmenterPromise = null;
    throw lastError instanceof Error
      ? lastError
      : new Error('MediaPipe ImageSegmenter unavailable on this device; using landmark hull hand isolation.');
  })();

  return sharedSegmenterPromise;
}

export interface BackgroundPresetMeta {
  id: ArBackgroundPreset;
  label: string;
  description: string;
}

export const AR_BACKGROUND_PRESETS: BackgroundPresetMeta[] = [
  { id: 'original', label: 'Original Camera', description: 'Unfiltered live camera feed' },
  { id: 'solid_slate', label: 'Clean Solid', description: 'Neutral slate matte studio background' },
  { id: 'dark_studio', label: 'Dark Studio', description: 'Deep vignette studio spotlight' },
  { id: 'light_studio', label: 'Light Studio', description: 'Bright clean studio backdrop' },
  { id: 'soft_gradient', label: 'Soft Gradient', description: 'Calming academic indigo gradient' },
  { id: 'custom_image', label: 'Custom Image', description: 'Your local uploaded image' },
  { id: 'transparent_cutout', label: 'Cutout Hands', description: 'Isolated transparent hand layer' },
];

export type CompositorSegmentationMode = 'passthrough' | 'ml_hand_focus' | 'landmark_hull_fallback';

/**
 * Pure helper computing whether hand focus compositing is active and which pipeline mode should run.
 */
export function resolveSegmentationMode(params: {
  background: ArBackgroundPreset;
  handFocusMode: boolean;
  quality: ArSegmentationQuality;
  segmenterReady: boolean;
  isLowPerfDevice: boolean;
}): CompositorSegmentationMode {
  if (params.background === 'original' && !params.handFocusMode) {
    return 'passthrough';
  }
  if (params.quality === 'performance' || params.isLowPerfDevice || !params.segmenterReady) {
    return 'landmark_hull_fallback';
  }
  return 'ml_hand_focus';
}

function drawBackgroundLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  preset: ArBackgroundPreset,
  customImage: HTMLImageElement | null
) {
  ctx.clearRect(0, 0, width, height);

  if (preset === 'transparent_cutout') {
    // Subtle translucent grid pattern so cutout mode stays legible over spatial surfaces
    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx.fillRect(0, 0, width, height);
    return;
  }

  if (preset === 'solid_slate') {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, width, height);
    return;
  }

  if (preset === 'dark_studio') {
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.45,
      width * 0.08,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.72
    );
    grad.addColorStop(0, '#1e293b');
    grad.addColorStop(0.55, '#090d1a');
    grad.addColorStop(1, '#020617');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  if (preset === 'light_studio') {
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.4,
      width * 0.05,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.78
    );
    grad.addColorStop(0, '#f8fafc');
    grad.addColorStop(0.7, '#e2e8f0');
    grad.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  if (preset === 'soft_gradient') {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#090d1f');
    grad.addColorStop(0.5, '#1e1b4b');
    grad.addColorStop(1, '#0c4a6e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  if (preset === 'custom_image' && customImage && customImage.complete && customImage.naturalWidth > 0) {
    const imgAspect = customImage.naturalWidth / customImage.naturalHeight;
    const viewAspect = width / height;
    let drawW = width;
    let drawH = height;
    let dx = 0;
    let dy = 0;
    if (imgAspect > viewAspect) {
      drawW = height * imgAspect;
      dx = (width - drawW) / 2;
    } else {
      drawH = width / imgAspect;
      dy = (height - drawH) / 2;
    }
    ctx.drawImage(customImage, dx, dy, drawW, drawH);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.25)';
    ctx.fillRect(0, 0, width, height);
    return;
  }

  // Fallback for custom_image before image loaded or original w/ handFocusMode
  ctx.fillStyle = '#090d1a';
  ctx.fillRect(0, 0, width, height);
}

/**
 * Draws smoothed dilated hand hulls from MediaPipe 21-landmark coordinates onto a mask canvas.
 */
function paintDilatedHandMask(
  maskCtx: CanvasRenderingContext2D,
  width: number,
  height: number,
  hands: TrackedHandData[]
) {
  maskCtx.clearRect(0, 0, width, height);
  if (hands.length === 0) return;

  maskCtx.save();
  maskCtx.fillStyle = '#ffffff';
  maskCtx.strokeStyle = '#ffffff';
  maskCtx.lineCap = 'round';
  maskCtx.lineJoin = 'round';
  maskCtx.shadowColor = '#ffffff';
  maskCtx.shadowBlur = 10;

  for (const hand of hands) {
    const pts = hand.viewportLandmarks;
    if (pts.length < 21) continue;

    // Estimate palm span in pixels to dilate proportionally across hand sizes / zoom levels
    const palmPx = Math.max(
      26,
      Math.hypot((pts[0].x - pts[9].x) * width, (pts[0].y - pts[9].y) * height)
    );
    const strokeRadius = Math.max(18, Math.min(48, palmPx * 0.36));

    // Palm hull + subtle wrist cuff
    maskCtx.beginPath();
    PALM_POLYGON_INDICES.forEach((idx, i) => {
      const px = pts[idx].x * width;
      const py = pts[idx].y * height;
      if (i === 0) maskCtx.moveTo(px, py);
      else maskCtx.lineTo(px, py);
    });
    maskCtx.closePath();
    maskCtx.lineWidth = strokeRadius * 1.15;
    maskCtx.stroke();
    maskCtx.fill();

    // Wrist collar
    maskCtx.beginPath();
    maskCtx.arc(pts[0].x * width, pts[0].y * height, strokeRadius * 0.85, 0, Math.PI * 2);
    maskCtx.fill();

    // Finger bones dilated smoothly so no finger tips clip
    maskCtx.lineWidth = strokeRadius * 0.92;
    maskCtx.beginPath();
    for (const [a, b] of HAND_CONNECTIONS) {
      maskCtx.moveTo(pts[a].x * width, pts[a].y * height);
      maskCtx.lineTo(pts[b].x * width, pts[b].y * height);
    }
    maskCtx.stroke();

    // Extra padding cap at every fingertip
    for (const tipIdx of [4, 8, 12, 16, 20]) {
      maskCtx.beginPath();
      maskCtx.arc(pts[tipIdx].x * width, pts[tipIdx].y * height, strokeRadius * 0.42, 0, Math.PI * 2);
      maskCtx.fill();
    }
  }

  maskCtx.restore();
}

export class ArHandFocusCompositor {
  private maskCanvas: HTMLCanvasElement;
  private maskCtx: CanvasRenderingContext2D;
  private handCanvas: HTMLCanvasElement;
  private handCtx: CanvasRenderingContext2D;
  private mlMaskCanvas: HTMLCanvasElement;
  private mlMaskCtx: CanvasRenderingContext2D;
  private mlImageData: ImageData | null = null;
  private smoothedAlphaMask: Float32Array | null = null;
  private lastSegmentTs = 0;

  constructor() {
    this.maskCanvas = document.createElement('canvas');
    this.maskCtx = this.maskCanvas.getContext('2d')!;
    this.handCanvas = document.createElement('canvas');
    this.handCtx = this.handCanvas.getContext('2d')!;
    this.mlMaskCanvas = document.createElement('canvas');
    this.mlMaskCtx = this.mlMaskCanvas.getContext('2d')!;
  }

  private ensureSize(width: number, height: number) {
    if (this.maskCanvas.width !== width || this.maskCanvas.height !== height) {
      this.maskCanvas.width = width;
      this.maskCanvas.height = height;
      this.handCanvas.width = width;
      this.handCanvas.height = height;
    }
  }

  /**
   * Renders background + isolated hands onto the target display <canvas>.
   * Video is drawn with matching object-fit: cover + optional mirrorX alignment.
   */
  renderFrame(params: {
    outputCanvas: HTMLCanvasElement;
    video: HTMLVideoElement;
    hands: TrackedHandData[];
    mirrorX: boolean;
    background: ArBackgroundPreset;
    handFocusMode: boolean;
    quality: ArSegmentationQuality;
    segmenter: ImageSegmenter | null;
    customImage: HTMLImageElement | null;
    isLowPerfDevice: boolean;
    nowTs: number;
  }): CompositorSegmentationMode {
    const {
      outputCanvas,
      video,
      hands,
      mirrorX,
      background,
      handFocusMode,
      quality,
      segmenter,
      customImage,
      isLowPerfDevice,
      nowTs,
    } = params;

    const mode = resolveSegmentationMode({
      background,
      handFocusMode,
      quality,
      segmenterReady: Boolean(segmenter),
      isLowPerfDevice,
    });

    const ctx = outputCanvas.getContext('2d');
    if (!ctx) return mode;

    const width = outputCanvas.width;
    const height = outputCanvas.height;
    if (width <= 0 || height <= 0) return mode;

    // 1. Background layer
    if (background === 'original' && handFocusMode) {
      // Softly blur/dim room behind isolated crisp hands
      ctx.save();
      ctx.clearRect(0, 0, width, height);
      this.drawCoverVideo(ctx, video, width, height, mirrorX);
      ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    } else {
      drawBackgroundLayer(ctx, width, height, background, customImage);
    }

    if (mode === 'passthrough') {
      return mode;
    }

    // 2. If no hands currently detected, keep clean background without flickering old body frames
    if (!hands || hands.length === 0 || video.readyState < 2 || video.videoWidth <= 0) {
      return mode;
    }

    this.ensureSize(width, height);

    // 3. Build 21-landmark dilated hand hull mask
    paintDilatedHandMask(this.maskCtx, width, height, hands);

    // 4. Optional MediaPipe ImageSegmenter refinement (constrained inside hand hull so body/face stays hidden!)
    const segIntervalMs = quality === 'quality' ? 40 : 75;
    if (mode === 'ml_hand_focus' && segmenter && nowTs - this.lastSegmentTs >= segIntervalMs) {
      this.lastSegmentTs = nowTs;
      try {
        const result = segmenter.segmentForVideo(video, performance.now());
        const mask = result?.confidenceMasks?.[0];
        if (mask) {
          const mw = mask.width;
          const mh = mask.height;
          const rawFloats = mask.getAsFloat32Array();
          if (this.mlMaskCanvas.width !== mw || this.mlMaskCanvas.height !== mh) {
            this.mlMaskCanvas.width = mw;
            this.mlMaskCanvas.height = mh;
            this.mlImageData = this.mlMaskCtx.createImageData(mw, mh);
            this.smoothedAlphaMask = new Float32Array(mw * mh);
          }
          const imgData = this.mlImageData!;
          const smoothBuf = this.smoothedAlphaMask!;
          const pxCount = mw * mh;
          for (let i = 0; i < pxCount; i++) {
            const conf = rawFloats[i] || 0;
            // Temporal EMA smoothing eliminates edge jitter
            const smoothed = smoothBuf[i] * 0.35 + conf * 0.65;
            smoothBuf[i] = smoothed;
            // Soft alpha feathering between 0.32 and 0.62 confidence
            const alpha = Math.max(0, Math.min(1, (smoothed - 0.32) / 0.3));
            const p4 = i * 4;
            imgData.data[p4] = 255;
            imgData.data[p4 + 1] = 255;
            imgData.data[p4 + 2] = 255;
            imgData.data[p4 + 3] = Math.round(alpha * 255);
          }
          this.mlMaskCtx.putImageData(imgData, 0, 0);
          result.close();
        }
      } catch {
        // Fallback smoothly to landmark hull if transient frame segmentation fails
      }
    }

    // 5. Extract live camera hand pixels masked by dilated hand hull (+ refined ML mask when available)
    this.handCtx.save();
    this.handCtx.clearRect(0, 0, width, height);
    this.handCtx.drawImage(this.maskCanvas, 0, 0);
    if (mode === 'ml_hand_focus' && this.mlMaskCanvas.width > 0 && this.mlMaskCanvas.height > 0) {
      this.handCtx.globalCompositeOperation = 'source-in';
      this.drawCoverSource(this.handCtx, this.mlMaskCanvas, this.mlMaskCanvas.width, this.mlMaskCanvas.height, width, height, mirrorX);
    }
    this.handCtx.globalCompositeOperation = 'source-in';
    this.drawCoverVideo(this.handCtx, video, width, height, mirrorX);
    this.handCtx.restore();

    // 6. Composite isolated crisp hands onto selected background
    ctx.drawImage(this.handCanvas, 0, 0);
    return mode;
  }

  private drawCoverVideo(
    ctx: CanvasRenderingContext2D,
    video: HTMLVideoElement,
    width: number,
    height: number,
    mirrorX: boolean
  ) {
    this.drawCoverSource(ctx, video, video.videoWidth, video.videoHeight, width, height, mirrorX);
  }

  private drawCoverSource(
    ctx: CanvasRenderingContext2D,
    source: CanvasImageSource,
    srcW: number,
    srcH: number,
    destW: number,
    destH: number,
    mirrorX: boolean
  ) {
    if (srcW <= 0 || srcH <= 0) return;
    const srcAspect = srcW / srcH;
    const destAspect = destW / destH;
    let drawW = destW;
    let drawH = destH;
    let dx = 0;
    let dy = 0;

    if (srcAspect > destAspect) {
      drawW = destH * srcAspect;
      dx = (destW - drawW) / 2;
    } else {
      drawH = destW / srcAspect;
      dy = (destH - drawH) / 2;
    }

    ctx.save();
    if (mirrorX) {
      ctx.translate(destW, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(source, dx, dy, drawW, drawH);
    ctx.restore();
  }
}

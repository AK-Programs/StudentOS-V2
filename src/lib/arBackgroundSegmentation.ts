/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra AR World — Background Replacement & Hand Focus Segmentation Engine
 *
 * Combines MediaPipe ImageSegmenter (person/foreground mask) with tracked MediaPipe
 * HandLandmarker hulls so Hand Focus Mode isolates only the user's hands (suppressing
 * room background, face, and body clutter) with temporal edge smoothing and zero
 * frame uploads. Falls back cleanly to local landmark-hull masking if segmenter assets
 * cannot load on constrained or offline devices.
 */

import { FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision';
import type { TrackedHandData } from './arHandTrackingEngine';

export type ArBackgroundPreset =
  | 'original'
  | 'solid_slate'
  | 'dark_studio'
  | 'light_studio'
  | 'soft_gradient'
  | 'custom_image'
  | 'transparent_cutout';

export type ArSegmentationQuality = 'performance' | 'balanced' | 'quality';

export interface ArBackgroundConfig {
  preset: ArBackgroundPreset;
  handFocusMode: boolean;
  quality: ArSegmentationQuality;
  customImageUrl: string | null;
}

export const DEFAULT_AR_BACKGROUND_CONFIG: ArBackgroundConfig = {
  preset: 'original',
  handFocusMode: false,
  quality: 'balanced',
  customImageUrl: null,
};

export const AR_BACKGROUND_PRESETS: ReadonlyArray<{
  id: ArBackgroundPreset;
  label: string;
  description: string;
}> = [
  { id: 'original', label: 'Original Camera', description: 'Live pass-through camera feed' },
  { id: 'dark_studio', label: 'Dark Studio', description: 'Deep obsidian studio lighting backdrop' },
  { id: 'light_studio', label: 'Light Studio', description: 'Clean bright laboratory studio' },
  { id: 'solid_slate', label: 'Clean Solid', description: 'Minimal distraction-free charcoal matte' },
  { id: 'soft_gradient', label: 'Soft Gradient', description: 'Calm atmospheric cyan-slate gradient' },
  { id: 'transparent_cutout', label: 'Transparent Cutout', description: 'Clean grid stage with isolated hands' },
  { id: 'custom_image', label: 'Custom Image', description: 'Use a local image on your device' },
];

const SEGMENTER_WASM_CANDIDATES = [
  '/node_modules/@mediapipe/tasks-vision/wasm',
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm',
];

const SELFIE_SEGMENTER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';

let sharedSegmenterPromise: Promise<ImageSegmenter> | null = null;
let sharedSegmenterInstance: ImageSegmenter | null = null;

export async function getSharedImageSegmenter(): Promise<ImageSegmenter> {
  if (sharedSegmenterInstance) return sharedSegmenterInstance;
  if (sharedSegmenterPromise) return sharedSegmenterPromise;

  sharedSegmenterPromise = (async () => {
    let lastErr: unknown = null;
    for (const wasmBase of SEGMENTER_WASM_CANDIDATES) {
      try {
        const vision = await FilesetResolver.forVisionTasks(wasmBase);
        try {
          const gpu = await ImageSegmenter.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: SELFIE_SEGMENTER_MODEL_URL,
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            outputCategoryMask: false,
            outputConfidenceMasks: true,
          });
          sharedSegmenterInstance = gpu;
          return gpu;
        } catch {
          const cpu = await ImageSegmenter.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: SELFIE_SEGMENTER_MODEL_URL,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            outputCategoryMask: false,
            outputConfidenceMasks: true,
          });
          sharedSegmenterInstance = cpu;
          return cpu;
        }
      } catch (err) {
        lastErr = err;
      }
    }
    sharedSegmenterPromise = null;
    throw lastErr instanceof Error ? lastErr : new Error('ImageSegmenter unavailable');
  })();

  return sharedSegmenterPromise;
}

export function disposeSharedImageSegmenter() {
  try {
    sharedSegmenterInstance?.close();
  } catch {}
  sharedSegmenterInstance = null;
  sharedSegmenterPromise = null;
}

/**
 * Pure helper evaluating which pipeline mode is active for a given configuration & segmenter availability.
 */
export function resolveBackgroundPipelineMode(
  config: ArBackgroundConfig,
  segmenterAvailable: boolean
): 'passthrough' | 'segmenter_hand_focus' | 'landmark_mask_fallback' {
  const needsMasking = config.handFocusMode || config.preset !== 'original';
  if (!needsMasking) return 'passthrough';
  return segmenterAvailable ? 'segmenter_hand_focus' : 'landmark_mask_fallback';
}

/**
 * Real-time local Canvas compositor that blends:
 *  - Selected studio/custom/transparent background
 *  - MediaPipe ImageSegmenter confidence mask (or landmark-hull fallback)
 *  - Dilated tracked HandLandmarker masks (to protect fingers & wrists and suppress face/body clutter)
 *  - Temporal smoothing buffer to prevent mask flicker
 */
export class ArHandFocusCompositor {
  private fgCanvas: HTMLCanvasElement | null = null;
  private maskCanvas: HTMLCanvasElement | null = null;
  private handHullCanvas: HTMLCanvasElement | null = null;
  private prevMaskAlpha: Float32Array | null = null;
  private customImg: HTMLImageElement | null = null;
  private customImgUrl: string | null = null;
  private lastSegmentTs = 0;

  private ensureCanvases(width: number, height: number) {
    if (typeof document === 'undefined') return;
    if (!this.fgCanvas) this.fgCanvas = document.createElement('canvas');
    if (!this.maskCanvas) this.maskCanvas = document.createElement('canvas');
    if (!this.handHullCanvas) this.handHullCanvas = document.createElement('canvas');

    for (const c of [this.fgCanvas, this.maskCanvas, this.handHullCanvas]) {
      if (c.width !== width || c.height !== height) {
        c.width = width;
        c.height = height;
      }
    }
  }

  private drawHandPreservationHull(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    hands: TrackedHandData[],
    quality: ArSegmentationQuality
  ) {
    ctx.clearRect(0, 0, w, h);
    if (!hands || hands.length === 0) return;

    const blurPx = quality === 'quality' ? 14 : quality === 'balanced' ? 10 : 6;
    ctx.save();
    ctx.filter = `blur(${blurPx}px)`;
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#ffffff';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const hand of hands) {
      const pts = hand.viewportLandmarks;
      if (!pts || pts.length < 21) continue;

      const palmSpan = Math.max(
        24,
        Math.hypot((pts[0].x - pts[9].x) * w, (pts[0].y - pts[9].y) * h)
      );

      // Palm silhouette
      const palmIds = [0, 1, 2, 5, 9, 13, 17];
      ctx.beginPath();
      palmIds.forEach((idx, i) => {
        const px = pts[idx].x * w;
        const py = pts[idx].y * h;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.lineWidth = palmSpan * 0.42;
      ctx.stroke();
      ctx.fill();

      // Finger capsules
      const chains = [
        [0, 1, 2, 3, 4],
        [5, 6, 7, 8],
        [9, 10, 11, 12],
        [13, 14, 15, 16],
        [17, 18, 19, 20],
      ];
      ctx.lineWidth = Math.max(18, palmSpan * 0.34);
      for (const chain of chains) {
        ctx.beginPath();
        chain.forEach((idx, i) => {
          const px = pts[idx].x * w;
          const py = pts[idx].y * h;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawBackground(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    config: ArBackgroundConfig
  ) {
    ctx.clearRect(0, 0, w, h);

    switch (config.preset) {
      case 'solid_slate': {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, w, h);
        break;
      }
      case 'dark_studio': {
        const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, Math.min(w, h) * 0.08, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
        grad.addColorStop(0, '#16223b');
        grad.addColorStop(0.55, '#090e1c');
        grad.addColorStop(1, '#04070e');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        break;
      }
      case 'light_studio': {
        const grad = ctx.createRadialGradient(w * 0.5, h * 0.4, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.85);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.6, '#e2e8f0');
        grad.addColorStop(1, '#cbd5e1');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        break;
      }
      case 'soft_gradient': {
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#09152b');
        grad.addColorStop(0.5, '#0f2942');
        grad.addColorStop(1, '#111827');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        break;
      }
      case 'transparent_cutout': {
        // Subtle architectural spatial grid over clean deep transparent tone
        ctx.fillStyle = 'rgba(7, 11, 20, 0.84)';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.1)';
        ctx.lineWidth = 1;
        const step = 44;
        for (let x = 0; x < w; x += step) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
          ctx.stroke();
        }
        for (let y = 0; y < h; y += step) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }
        break;
      }
      case 'custom_image': {
        if (config.customImageUrl && config.customImageUrl !== this.customImgUrl) {
          this.customImgUrl = config.customImageUrl;
          const img = new Image();
          img.src = config.customImageUrl;
          this.customImg = img;
        }
        if (this.customImg && this.customImg.complete && this.customImg.naturalWidth > 0) {
          const imgAspect = this.customImg.naturalWidth / this.customImg.naturalHeight;
          const viewAspect = w / h;
          let dw = w;
          let dh = h;
          let dx = 0;
          let dy = 0;
          if (imgAspect > viewAspect) {
            dw = h * imgAspect;
            dx = (w - dw) / 2;
          } else {
            dh = w / imgAspect;
            dy = (h - dh) / 2;
          }
          ctx.drawImage(this.customImg, dx, dy, dw, dh);
        } else {
          ctx.fillStyle = '#0b1324';
          ctx.fillRect(0, 0, w, h);
        }
        break;
      }
      default:
        break;
    }
  }

  renderFrame(params: {
    outputCanvas: HTMLCanvasElement;
    video: HTMLVideoElement;
    mirrorX: boolean;
    hands: TrackedHandData[];
    config: ArBackgroundConfig;
    segmenter: ImageSegmenter | null;
    nowTs: number;
  }) {
    const { outputCanvas, video, mirrorX, hands, config, segmenter, nowTs } = params;
    const w = outputCanvas.width;
    const h = outputCanvas.height;
    if (w <= 0 || h <= 0 || video.videoWidth <= 0 || video.videoHeight <= 0) return;

    const outCtx = outputCanvas.getContext('2d');
    if (!outCtx) return;

    const needsBgWork = config.handFocusMode || config.preset !== 'original';
    if (!needsBgWork) {
      outCtx.clearRect(0, 0, w, h);
      return;
    }

    const scaleFactor = config.quality === 'quality' ? 0.65 : config.quality === 'balanced' ? 0.48 : 0.34;
    const workW = Math.max(160, Math.round(w * scaleFactor));
    const workH = Math.max(120, Math.round(h * scaleFactor));
    this.ensureCanvases(workW, workH);

    if (!this.fgCanvas || !this.maskCanvas || !this.handHullCanvas) return;
    const fgCtx = this.fgCanvas.getContext('2d');
    const maskCtx = this.maskCanvas.getContext('2d');
    const hullCtx = this.handHullCanvas.getContext('2d');
    if (!fgCtx || !maskCtx || !hullCtx) return;

    // 1. Draw object-cover mirrored video into fgCanvas
    const vAspect = video.videoWidth / video.videoHeight;
    const cAspect = workW / workH;
    let dw = workW;
    let dh = workH;
    let dx = 0;
    let dy = 0;
    if (vAspect > cAspect) {
      dw = workH * vAspect;
      dx = (workW - dw) / 2;
    } else {
      dh = workW / vAspect;
      dy = (workH - dh) / 2;
    }

    fgCtx.save();
    fgCtx.clearRect(0, 0, workW, workH);
    if (mirrorX) {
      fgCtx.translate(workW, 0);
      fgCtx.scale(-1, 1);
    }
    fgCtx.drawImage(video, dx, dy, dw, dh);
    fgCtx.restore();

    // 2. Build dilated hand hull mask from live 21-point landmarks
    this.drawHandPreservationHull(hullCtx, workW, workH, hands, config.quality);

    // 3. Build foreground mask combining MediaPipe ImageSegmenter (when available) + hand hull intersection
    const minIntervalMs = config.quality === 'quality' ? 16 : config.quality === 'balanced' ? 33 : 55;
    let usedSegmenter = false;

    if (segmenter && nowTs - this.lastSegmentTs >= minIntervalMs) {
      this.lastSegmentTs = nowTs;
      try {
        const segResult = segmenter.segmentForVideo(video, nowTs);
        const confMask = segResult.confidenceMasks?.[0];
        if (confMask) {
          const mw = confMask.width;
          const mh = confMask.height;
          const rawFloats = confMask.getAsFloat32Array();
          const hullData = hullCtx.getImageData(0, 0, workW, workH).data;
          const imgData = maskCtx.createImageData(workW, workH);
          const total = workW * workH;

          if (!this.prevMaskAlpha || this.prevMaskAlpha.length !== total) {
            this.prevMaskAlpha = new Float32Array(total);
          }

          for (let y = 0; y < workH; y++) {
            const sy = Math.min(mh - 1, Math.floor((y / workH) * mh));
            for (let x = 0; x < workW; x++) {
              const mirroredX = mirrorX ? workW - 1 - x : x;
              const sx = Math.min(mw - 1, Math.floor((mirroredX / workW) * mw));
              const personConf = rawFloats[sy * mw + sx] ?? 0;

              const idx = y * workW + x;
              const handHullVal = hullData[idx * 4 + 3] / 255;

              let targetAlpha = personConf;
              if (config.handFocusMode) {
                // Hand Focus Mode: require hand proximity OR strong intersection with person silhouette so face/torso are suppressed!
                if (hands.length > 0) {
                  targetAlpha = Math.max(handHullVal * 0.92, personConf * handHullVal * 1.15);
                } else {
                  // No hands in view: keep studio clean with faint preview hint
                  targetAlpha = 0;
                }
              } else {
                // Normal background replacement: keep full segmented foreground + extra protection around fingers
                targetAlpha = Math.max(personConf, handHullVal * 0.9);
              }

              // Temporal EMA smoothing reduces edge jitter & finger flicker
              const smoothed = this.prevMaskAlpha[idx] * 0.35 + Math.min(1, targetAlpha) * 0.65;
              this.prevMaskAlpha[idx] = smoothed;

              const px = idx * 4;
              imgData.data[px] = 255;
              imgData.data[px + 1] = 255;
              imgData.data[px + 2] = 255;
              imgData.data[px + 3] = Math.round(smoothed * 255);
            }
          }
          maskCtx.putImageData(imgData, 0, 0);
          usedSegmenter = true;
        }
        segResult.close();
      } catch {
        usedSegmenter = false;
      }
    }

    if (!usedSegmenter && !this.prevMaskAlpha) {
      // Landmark-hull foreground mask fallback (never blocks tracking or shows fake plain overlay over hands)
      maskCtx.clearRect(0, 0, workW, workH);
      maskCtx.drawImage(this.handHullCanvas, 0, 0);
    } else if (!usedSegmenter && config.handFocusMode && !segmenter) {
      maskCtx.clearRect(0, 0, workW, workH);
      maskCtx.drawImage(this.handHullCanvas, 0, 0);
    }

    // 4. Cut out foreground hands cleanly using destination-in compositing
    fgCtx.save();
    fgCtx.globalCompositeOperation = 'destination-in';
    fgCtx.drawImage(this.maskCanvas, 0, 0);
    fgCtx.restore();

    // 5. Render chosen studio/custom background + isolated foreground hands onto visible canvas
    if (config.preset === 'original' && config.handFocusMode) {
      // Hand Focus Mode over dimmed original room background so hands pop cleanly
      outCtx.save();
      if (mirrorX) {
        outCtx.translate(w, 0);
        outCtx.scale(-1, 1);
      }
      let fdw = w;
      let fdh = h;
      let fdx = 0;
      let fdy = 0;
      const fvAspect = video.videoWidth / video.videoHeight;
      const fcAspect = w / h;
      if (fvAspect > fcAspect) {
        fdw = h * fvAspect;
        fdx = (w - fdw) / 2;
      } else {
        fdh = w / fvAspect;
        fdy = (h - fdh) / 2;
      }
      outCtx.filter = 'blur(8px) brightness(0.28)';
      outCtx.drawImage(video, fdx, fdy, fdw, fdh);
      outCtx.restore();
    } else {
      this.drawBackground(outCtx, w, h, config);
    }

    outCtx.drawImage(this.fgCanvas, 0, 0, w, h);
  }
}

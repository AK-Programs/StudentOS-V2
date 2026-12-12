/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra AR World — Real Device Capability Detection & On-Device Hand Gesture Engine
 *
 * Privacy Guarantees:
 * - Camera stream is requested ONLY on explicit user action.
 * - All hand/motion tracking executes 100% locally in-browser on an offscreen 160x120 canvas.
 * - Zero camera frames are recorded, persisted, or uploaded to any server.
 * - Zero biometric profiles or hand imagery are retained.
 * - stopMediaStreamSafely() terminates every video/audio track immediately on exit.
 */

export interface ArDeviceCapabilities {
  hasCameraApi: boolean;
  hasWebGL2: boolean;
  isSoftwareWebGL: boolean;
  supportsWebXRAr: boolean;
  supportsWebXRHandTracking: boolean;
  supportsDeviceMotion: boolean;
  isSecureContext: boolean;
  isMobile: boolean;
  recommendedMode: 'camera_ar' | 'webxr_ar' | 'standard_3d_fallback';
  summaryText: string;
}

export type ArGestureKind =
  | 'none'
  | 'open_palm'
  | 'pinch'
  | 'pinch_drag'
  | 'two_hand_scale'
  | 'two_hand_rotate'
  | 'swipe_left'
  | 'swipe_right'
  | 'paused';

export interface ArGestureFrame {
  gesture: ArGestureKind;
  trackingActive: boolean;
  cursorX: number; // Normalized 0..1 (viewport coordinates)
  cursorY: number; // Normalized 0..1
  deltaX: number;
  deltaY: number;
  scaleDelta: number; // 1.0 = neutral
  rotateDelta: number; // radians
  confidence: number; // 0..1
  handCount: 0 | 1 | 2;
  statusMessage: string;
}

export function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export async function probeArDeviceCapabilities(): Promise<ArDeviceCapabilities> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      hasCameraApi: false,
      hasWebGL2: false,
      isSoftwareWebGL: true,
      supportsWebXRAr: false,
      supportsWebXRHandTracking: false,
      supportsDeviceMotion: false,
      isSecureContext: false,
      isMobile: false,
      recommendedMode: 'standard_3d_fallback',
      summaryText: 'Server environment detected; browser required for AR.',
    };
  }

  const isSecureContext = Boolean(window.isSecureContext);
  const hasCameraApi = Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function');
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');

  let hasWebGL2 = false;
  try {
    const testCanvas = document.createElement('canvas');
    const gl = testCanvas.getContext('webgl2');
    hasWebGL2 = Boolean(gl);
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    hasWebGL2 = false;
  }
  const isSoftwareWebGL = detectSoftwareWebGL();

  let supportsWebXRAr = false;
  let supportsWebXRHandTracking = false;
  const xr = (navigator as any).xr;
  if (xr && typeof xr.isSessionSupported === 'function') {
    try {
      supportsWebXRAr = Boolean(await xr.isSessionSupported('immersive-ar'));
      if (supportsWebXRAr && typeof xr.isSessionSupported === 'function') {
        // Native WebXR hand-tracking is typically exposed on XR headsets / ARCore Chromium flags
        supportsWebXRHandTracking = Boolean((window as any).XRHand);
      }
    } catch {
      supportsWebXRAr = false;
    }
  }

  const supportsDeviceMotion = typeof window.DeviceOrientationEvent !== 'undefined';

  let recommendedMode: ArDeviceCapabilities['recommendedMode'] = 'standard_3d_fallback';
  let summaryText =
    'Camera AR is unavailable in this browser context. You can still inspect every 3D HoloLab model using interactive 3D mode with mouse, touch, or keyboard.';

  if (supportsWebXRAr && hasCameraApi && hasWebGL2) {
    recommendedMode = 'webxr_ar';
    summaryText =
      'This device supports WebXR Immersive AR and live camera passthrough. Camera-based AR and on-device hand gesture controls are ready.';
  } else if (hasCameraApi && isSecureContext && hasWebGL2) {
    recommendedMode = 'camera_ar';
    summaryText =
      'Live camera passthrough AR and on-device camera hand-gesture tracking are supported. Native WebXR surface hit-testing is not exposed by this browser, so virtual reticle placement and touch/gesture controls are enabled.';
  }

  return {
    hasCameraApi,
    hasWebGL2,
    isSoftwareWebGL,
    supportsWebXRAr,
    supportsWebXRHandTracking,
    supportsDeviceMotion,
    isSecureContext,
    isMobile,
    recommendedMode,
    summaryText,
  };
}

export async function requestArCameraStream(preferEnvironment = true): Promise<{
  ok: boolean;
  stream?: MediaStream;
  facingMode?: 'environment' | 'user';
  error?: string;
}> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return {
      ok: false,
      error: 'This browser does not expose camera access (navigator.mediaDevices.getUserMedia).',
    };
  }

  const attempts: Array<{ mode: 'environment' | 'user'; constraints: MediaStreamConstraints }> = preferEnvironment
    ? [
        {
          mode: 'environment',
          constraints: {
            audio: false,
            video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          },
        },
        {
          mode: 'user',
          constraints: {
            audio: false,
            video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
          },
        },
      ]
    : [
        {
          mode: 'user',
          constraints: {
            audio: false,
            video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
          },
        },
      ];

  let lastErr = '';
  for (const attempt of attempts) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(attempt.constraints);
      return { ok: true, stream, facingMode: attempt.mode };
    } catch (err: any) {
      lastErr = err?.name === 'NotAllowedError'
        ? 'Camera permission was denied. Allow camera access or switch to Standard 3D Mode.'
        : err?.name === 'NotFoundError'
        ? 'No camera was detected on this device. You can continue in Standard 3D Mode.'
        : err?.message || 'Unable to start camera stream.';
      if (err?.name === 'NotAllowedError') break;
    }
  }
  return { ok: false, error: lastErr || 'Camera could not be started.' };
}

export function stopMediaStreamSafely(stream: MediaStream | null | undefined): void {
  if (!stream) return;
  try {
    stream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // Ignore already-stopped track errors
      }
    });
  } catch {
    // Ignore cleanup errors
  }
}

/**
 * On-Device Camera Hand & Motion Gesture Tracker
 * Analyzes downsampled 160x120 frames locally from an active <video> element:
 * - Detects hand/skin-tone + motion regions on left & right halves for 1-hand or 2-hand tracking
 * - Produces smooth EMA cursor coordinates, pinch/drag detection via compactness + dwell,
 *   horizontal swipe via sustained velocity, and 2-hand scale/rotation deltas.
 * - Zero cloud calls, zero storage, zero biometric identification.
 */
export class OnDeviceCameraGestureTracker {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private prevLuma: Uint8ClampedArray | null = null;
  private rafId: number | null = null;
  private running = false;
  private paused = false;
  private sensitivity = 1.0; // 0.5 .. 1.8
  private mirrorX = false;

  // Temporal smoothing & state
  private smoothX = 0.5;
  private smoothY = 0.5;
  private prevSmoothX = 0.5;
  private prevSmoothY = 0.5;
  private lastPinchAt = 0;
  private pinchFrames = 0;
  private lastSwipeAt = 0;
  private velocityBuffer: number[] = [];
  private prevTwoHandDist: number | null = null;
  private prevTwoHandAngle: number | null = null;
  private lostFrames = 0;
  private lastFrameTs = 0;

  private readonly width = 160;
  private readonly height = 120;

  constructor(options?: { sensitivity?: number; mirrorX?: boolean }) {
    if (options?.sensitivity) this.sensitivity = options.sensitivity;
    if (options?.mirrorX !== undefined) this.mirrorX = options.mirrorX;
  }

  setSensitivity(val: number) {
    this.sensitivity = Math.max(0.4, Math.min(2.0, val));
  }

  setMirrorX(mirror: boolean) {
    this.mirrorX = mirror;
  }

  setPaused(p: boolean) {
    this.paused = p;
  }

  isPaused(): boolean {
    return this.paused;
  }

  start(videoEl: HTMLVideoElement, onFrame: (frame: ArGestureFrame) => void) {
    this.stop();
    if (typeof document === 'undefined') return;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.running = true;
    this.prevLuma = null;
    this.lostFrames = 0;

    const loop = (ts: number) => {
      if (!this.running) return;
      this.rafId = requestAnimationFrame(loop);

      // Process at ~20 Hz to keep mobile CPU and battery cool alongside WebGL
      if (ts - this.lastFrameTs < 48) return;
      this.lastFrameTs = ts;

      if (this.paused) {
        onFrame({
          gesture: 'paused',
          trackingActive: false,
          cursorX: this.smoothX,
          cursorY: this.smoothY,
          deltaX: 0,
          deltaY: 0,
          scaleDelta: 1,
          rotateDelta: 0,
          confidence: 0,
          handCount: 0,
          statusMessage: 'Gesture tracking paused — resume anytime or use touch/mouse.',
        });
        return;
      }

      if (!this.ctx || videoEl.readyState < 2 || videoEl.videoWidth === 0) return;
      const frame = this.analyzeVideoFrame(videoEl, ts);
      onFrame(frame);
    };

    this.rafId = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.prevLuma = null;
    this.prevTwoHandDist = null;
    this.prevTwoHandAngle = null;
    this.ctx = null;
    this.canvas = null;
  }

  private analyzeVideoFrame(videoEl: HTMLVideoElement, nowTs: number): ArGestureFrame {
    const w = this.width;
    const h = this.height;
    this.ctx!.drawImage(videoEl, 0, 0, w, h);
    const img = this.ctx!.getImageData(0, 0, w, h).data;

    const luma = new Uint8ClampedArray(w * h);
    const motionThresh = Math.round(24 / this.sensitivity);

    let leftSumX = 0;
    let leftSumY = 0;
    let leftCount = 0;
    let rightSumX = 0;
    let rightSumY = 0;
    let rightCount = 0;

    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;

    for (let y = 4; y < h - 4; y += 2) {
      for (let x = 4; x < w - 4; x += 2) {
        const p = (y * w + x) * 4;
        const r = img[p];
        const g = img[p + 1];
        const b = img[p + 2];

        const Y = (r * 77 + g * 150 + b * 29) >> 8;
        luma[y * w + x] = Y;

        // YCbCr skin chromaticity bounds (broad inclusive range across skin tones) + motion reinforcement
        const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
        const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
        const isSkinTone = cr >= 133 && cr <= 178 && cb >= 75 && cb <= 130 && Y > 35;

        const prevY = this.prevLuma ? this.prevLuma[y * w + x] : Y;
        const isMoving = Math.abs(Y - prevY) > motionThresh;

        if (isSkinTone && (isMoving || this.lostFrames < 10)) {
          if (x < w / 2) {
            leftSumX += x;
            leftSumY += y;
            leftCount++;
          } else {
            rightSumX += x;
            rightSumY += y;
            rightCount++;
          }
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    this.prevLuma = luma;

    const totalCount = leftCount + rightCount;
    const minClusterPixels = Math.max(18, Math.round(30 / this.sensitivity));

    if (totalCount < minClusterPixels) {
      this.lostFrames++;
      this.pinchFrames = 0;
      this.prevTwoHandDist = null;
      this.prevTwoHandAngle = null;
      return {
        gesture: 'none',
        trackingActive: false,
        cursorX: this.smoothX,
        cursorY: this.smoothY,
        deltaX: 0,
        deltaY: 0,
        scaleDelta: 1,
        rotateDelta: 0,
        confidence: 0,
        handCount: 0,
        statusMessage:
          this.lostFrames > 15
            ? 'Hand not visible — hold your open palm in good lighting 30–60 cm from the camera.'
            : 'Searching for hand…',
      };
    }

    this.lostFrames = 0;
    const twoHandsDetected = leftCount >= minClusterPixels && rightCount >= minClusterPixels;

    if (twoHandsDetected) {
      const lx = leftSumX / leftCount / w;
      const ly = leftSumY / leftCount / h;
      const rx = rightSumX / rightCount / w;
      const ry = rightSumY / rightCount / h;
      const dist = Math.hypot(rx - lx, ry - ly);
      const angle = Math.atan2(ry - ly, rx - lx);

      let scaleDelta = 1;
      let rotateDelta = 0;
      let gesture: ArGestureKind = 'two_hand_scale';

      if (this.prevTwoHandDist !== null && this.prevTwoHandAngle !== null) {
        const dRatio = dist / Math.max(0.05, this.prevTwoHandDist);
        const dAngle = angle - this.prevTwoHandAngle;
        if (Math.abs(dRatio - 1) > 0.025) {
          scaleDelta = Math.max(0.85, Math.min(1.15, dRatio));
          gesture = 'two_hand_scale';
        } else if (Math.abs(dAngle) > 0.04) {
          rotateDelta = Math.max(-0.25, Math.min(0.25, dAngle));
          gesture = 'two_hand_rotate';
        }
      }
      this.prevTwoHandDist = dist;
      this.prevTwoHandAngle = angle;

      const midX = this.mirrorX ? 1 - (lx + rx) / 2 : (lx + rx) / 2;
      const midY = (ly + ry) / 2;
      this.smoothX = this.smoothX * 0.65 + midX * 0.35;
      this.smoothY = this.smoothY * 0.65 + midY * 0.35;

      return {
        gesture,
        trackingActive: true,
        cursorX: this.smoothX,
        cursorY: this.smoothY,
        deltaX: 0,
        deltaY: 0,
        scaleDelta,
        rotateDelta,
        confidence: Math.min(1, totalCount / 180),
        handCount: 2,
        statusMessage:
          gesture === 'two_hand_rotate'
            ? 'Two-hand rotate active'
            : 'Two-hand spread/pinch scaling active',
      };
    }

    // Single hand tracking
    this.prevTwoHandDist = null;
    this.prevTwoHandAngle = null;

    const rawX = (leftSumX + rightSumX) / totalCount / w;
    const rawY = (leftSumY + rightSumY) / totalCount / h;
    const normX = this.mirrorX ? 1 - rawX : rawX;
    const normY = rawY;

    this.prevSmoothX = this.smoothX;
    this.prevSmoothY = this.smoothY;
    const alpha = Math.min(0.55, 0.32 * this.sensitivity);
    this.smoothX = this.smoothX * (1 - alpha) + normX * alpha;
    this.smoothY = this.smoothY * (1 - alpha) + normY * alpha;

    const deltaX = this.smoothX - this.prevSmoothX;
    const deltaY = this.smoothY - this.prevSmoothY;

    // Track horizontal velocity for swipe detection
    this.velocityBuffer.push(deltaX);
    if (this.velocityBuffer.length > 5) this.velocityBuffer.shift();
    const sumVelX = this.velocityBuffer.reduce((a, b) => a + b, 0);

    if (nowTs - this.lastSwipeAt > 900 && Math.abs(sumVelX) > 0.22 / this.sensitivity) {
      this.lastSwipeAt = nowTs;
      this.velocityBuffer = [];
      const swipeKind: ArGestureKind = sumVelX > 0 ? 'swipe_right' : 'swipe_left';
      return {
        gesture: swipeKind,
        trackingActive: true,
        cursorX: this.smoothX,
        cursorY: this.smoothY,
        deltaX,
        deltaY,
        scaleDelta: 1,
        rotateDelta: 0,
        confidence: 0.85,
        handCount: 1,
        statusMessage: swipeKind === 'swipe_right' ? 'Swipe Right detected' : 'Swipe Left detected',
      };
    }

    // Bounding-box compactness + stillness detects pinch vs open palm
    const boxArea = Math.max(1, (maxX - minX) * (maxY - minY));
    const fillDensity = (totalCount * 4) / boxArea;
    const isSteady = Math.hypot(deltaX, deltaY) < 0.025;
    const isCompactPinch = fillDensity > 0.42 && totalCount < 210;

    let gesture: ArGestureKind = 'open_palm';
    let statusMessage = 'Open palm — interaction cursor active';

    if (isCompactPinch) {
      this.pinchFrames++;
      if (this.pinchFrames >= 5 && !isSteady) {
        gesture = 'pinch_drag';
        statusMessage = 'Pinch & hold — dragging object';
      } else if (this.pinchFrames === 3 && nowTs - this.lastPinchAt > 650) {
        this.lastPinchAt = nowTs;
        gesture = 'pinch';
        statusMessage = 'Pinch select recognized';
      }
    } else {
      this.pinchFrames = 0;
    }

    return {
      gesture,
      trackingActive: true,
      cursorX: this.smoothX,
      cursorY: this.smoothY,
      deltaX,
      deltaY,
      scaleDelta: 1,
      rotateDelta: 0,
      confidence: Math.min(1, totalCount / 140),
      handCount: 1,
      statusMessage,
    };
  }
}

export const AR_ONBOARDING_COMPLETED_KEY = 'veylentra_ar_world_onboarding_done_v1';

export function hasCompletedArOnboarding(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(AR_ONBOARDING_COMPLETED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markArOnboardingCompleted(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AR_ONBOARDING_COMPLETED_KEY, 'true');
  } catch {
    // Ignore
  }
}

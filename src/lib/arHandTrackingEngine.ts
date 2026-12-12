/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra AR World — Real MediaPipe Hand Landmarker + Centralized 10-Gesture Engine
 *
 * Architecture:
 * - Uses @mediapipe/tasks-vision HandLandmarker (21 3D landmarks per hand, up to 2 hands)
 * - Runs 100% locally on-device; zero frames recorded, stored, or transmitted
 * - Pure deterministic ArLandmarkGestureClassifier separated from UI actions & testable with synthetic landmarks
 * - Exact object-cover coordinate mapping + horizontal mirroring so virtual hand aligns 1:1 with live video
 */

import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

export interface HandLandmarkPoint {
  x: number; // Normalized 0..1 in video frame space
  y: number; // Normalized 0..1 in video frame space
  z: number;
}

export interface TrackedHandData {
  handedness: 'Left' | 'Right';
  score: number;
  landmarks: HandLandmarkPoint[]; // 21 MediaPipe landmarks (raw smoothed video-normalized)
  viewportLandmarks: Array<{ x: number; y: number }>; // Mapped to viewport 0..1 accounting for object-cover + mirror
}

export type ArSessionPhase =
  | 'idle'
  | 'camera_requesting'
  | 'camera_granted'
  | 'video_ready'
  | 'model_loading'
  | 'tracking_ready'
  | 'hand_detected'
  | 'tracking_lost'
  | 'camera_error'
  | 'tracking_error'
  | 'stopped';

export type ArGestureKind =
  | 'none'
  | 'point'
  | 'pinch'
  | 'pinch_drag'
  | 'pinch_release'
  | 'open_palm'
  | 'closed_fist'
  | 'two_hand_scale'
  | 'two_hand_rotate'
  | 'swipe_left'
  | 'swipe_right'
  | 'two_finger_scroll'
  | 'pause_toggle'
  | 'paused';

export interface ArGestureSnapshot {
  gesture: ArGestureKind;
  acceptedGesture: ArGestureKind | null;
  acceptedAt: number;
  ignoredReason: string | null;
  trackingActive: boolean;
  paused: boolean;
  hands: TrackedHandData[];
  handCount: 0 | 1 | 2;
  cursorX: number; // Viewport normalized 0..1
  cursorY: number; // Viewport normalized 0..1
  deltaX: number;
  deltaY: number;
  scaleDelta: number; // 1.0 = neutral
  rotateDelta: number; // radians
  scrollDeltaY: number;
  pinchRatio: number; // thumb-index distance / palm size
  confidence: number; // 0..1
  statusMessage: string;
  timestamp: number;
}

export const HAND_CONNECTIONS: ReadonlyArray<[number, number]> = [
  // Thumb
  [0, 1], [1, 2], [2, 3], [3, 4],
  // Index
  [0, 5], [5, 6], [6, 7], [7, 8],
  // Middle
  [0, 9], [9, 10], [10, 11], [11, 12],
  // Ring
  [0, 13], [13, 14], [14, 15], [15, 16],
  // Pinky
  [0, 17], [17, 18], [18, 19], [19, 20],
  // Palm knuckles
  [5, 9], [9, 13], [13, 17],
];

export const PALM_POLYGON_INDICES = [0, 1, 5, 9, 13, 17] as const;
export const FINGERTIP_INDICES = [4, 8, 12, 16, 20] as const;

export const INITIAL_GESTURE_SNAPSHOT: ArGestureSnapshot = {
  gesture: 'none',
  acceptedGesture: null,
  acceptedAt: 0,
  ignoredReason: null,
  trackingActive: false,
  paused: false,
  hands: [],
  handCount: 0,
  cursorX: 0.5,
  cursorY: 0.5,
  deltaX: 0,
  deltaY: 0,
  scaleDelta: 1,
  rotateDelta: 0,
  scrollDeltaY: 0,
  pinchRatio: 1,
  confidence: 0,
  statusMessage: 'Show your hand to the camera.',
  timestamp: 0,
};

function dist2D(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Maps a normalized video landmark (0..1, 0..1) into normalized viewport coordinates (0..1, 0..1)
 * matching CSS `object-fit: cover` and optional horizontal mirror (front-facing selfie camera).
 */
export function mapNormalizedLandmarkToViewport(
  pt: { x: number; y: number },
  videoWidth: number,
  videoHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  mirrorX: boolean
): { x: number; y: number } {
  const vx = mirrorX ? 1 - pt.x : pt.x;
  const vy = pt.y;
  if (videoWidth <= 0 || videoHeight <= 0 || viewportWidth <= 0 || viewportHeight <= 0) {
    return { x: vx, y: vy };
  }
  const videoAspect = videoWidth / videoHeight;
  const viewAspect = viewportWidth / viewportHeight;
  let sx = vx;
  let sy = vy;

  if (videoAspect > viewAspect) {
    // Video is wider than viewport: horizontal edges cropped by object-cover
    const renderedWidth = viewportHeight * videoAspect;
    const cropX = (renderedWidth - viewportWidth) / 2;
    sx = (vx * renderedWidth - cropX) / viewportWidth;
  } else {
    // Video is taller than viewport: vertical edges cropped by object-cover
    const renderedHeight = viewportWidth / videoAspect;
    const cropY = (renderedHeight - viewportHeight) / 2;
    sy = (vy * renderedHeight - cropY) / viewportHeight;
  }

  return {
    x: Math.max(0, Math.min(1, sx)),
    y: Math.max(0, Math.min(1, sy)),
  };
}

interface FingerStates {
  thumbExtended: boolean;
  indexExtended: boolean;
  middleExtended: boolean;
  ringExtended: boolean;
  pinkyExtended: boolean;
  palmSize: number;
  pinchRatio: number;
  isPinching: boolean;
}

/**
 * Evaluates extension of all 5 fingers & scale-invariant pinch ratio from 21 MediaPipe landmarks.
 * Uses distance from wrist (0) relative to PIP/MCP joints so detection works regardless of hand rotation.
 */
export function analyzeHandPose(landmarks: HandLandmarkPoint[], sensitivity = 1.0): FingerStates {
  const wrist = landmarks[0];
  const palmSize = Math.max(0.04, dist2D(wrist, landmarks[9]));

  const isFingerExtended = (tipIdx: number, pipIdx: number, mcpIdx: number) => {
    const tipDist = dist2D(wrist, landmarks[tipIdx]);
    const pipDist = dist2D(wrist, landmarks[pipIdx]);
    const mcpDist = dist2D(wrist, landmarks[mcpIdx]);
    return tipDist > pipDist * 1.08 && tipDist > mcpDist * 1.18;
  };

  // Thumb: extended when tip (4) is noticeably farther from pinky MCP (17) than IP (3) is
  const thumbTipSpread = dist2D(landmarks[4], landmarks[17]);
  const thumbIpSpread = dist2D(landmarks[3], landmarks[17]);
  const thumbExtended = thumbTipSpread > thumbIpSpread * 1.06 && dist2D(landmarks[4], landmarks[5]) > palmSize * 0.42;

  const indexExtended = isFingerExtended(8, 6, 5);
  const middleExtended = isFingerExtended(12, 10, 9);
  const ringExtended = isFingerExtended(16, 14, 13);
  const pinkyExtended = isFingerExtended(20, 18, 17);

  const pinchDist = dist2D(landmarks[4], landmarks[8]);
  const pinchRatio = pinchDist / palmSize;
  const pinchThreshold = 0.34 + (sensitivity - 1.0) * 0.08;
  const isPinching = pinchRatio < Math.max(0.24, Math.min(0.46, pinchThreshold));

  return {
    thumbExtended,
    indexExtended,
    middleExtended,
    ringExtended,
    pinkyExtended,
    palmSize,
    pinchRatio,
    isPinching,
  };
}

/**
 * Centralized, stateful, strictly non-overlapping 10-gesture recognizer.
 * Takes real 21-landmark hand frames, applies temporal stability, EMA smoothing,
 * cooldowns, release events, and accidental-trigger filtering.
 */
export class ArLandmarkGestureClassifier {
  private sensitivity = 1.0;
  private paused = false;

  // Smoothed landmarks per hand slot (0 and 1)
  private smoothedHands: Array<HandLandmarkPoint[] | null> = [null, null];

  // Cursor & motion state
  private smoothCursorX = 0.5;
  private smoothCursorY = 0.5;
  private prevCursorX = 0.5;
  private prevCursorY = 0.5;

  // Pinch state machine (prevents repeated clicks while held & separates click vs drag)
  private pinchHoldFrames = 0;
  private pinchActive = false;
  private pinchOriginX = 0.5;
  private pinchOriginY = 0.5;
  private lastPinchClickAt = 0;

  // Pause gesture hold (3-finger pause hold: index+middle+ring extended, pinky curled)
  private pauseHoldFrames = 0;
  private lastPauseToggleAt = 0;

  // Two-hand transform tracking
  private prevTwoHandDist: number | null = null;
  private prevTwoHandAngle: number | null = null;
  private prevTwoHandMidX: number | null = null;
  private prevTwoHandMidY: number | null = null;

  // Two-finger scroll tracking
  private prevScrollY: number | null = null;

  // Horizontal swipe detection (open palm wrist velocity)
  private swipeHistory: Array<{ x: number; t: number }> = [];
  private lastSwipeAt = 0;

  // Tracking loss & last accepted visual feedback
  private lostFrames = 0;
  private lastAcceptedGesture: ArGestureKind | null = null;
  private lastAcceptedAt = 0;

  constructor(options?: { sensitivity?: number }) {
    if (typeof options?.sensitivity === 'number') {
      this.setSensitivity(options.sensitivity);
    }
  }

  setSensitivity(val: number) {
    this.sensitivity = Math.max(0.5, Math.min(1.8, val));
  }

  setPaused(next: boolean) {
    this.paused = next;
  }

  isPaused(): boolean {
    return this.paused;
  }

  reset() {
    this.smoothedHands = [null, null];
    this.pinchHoldFrames = 0;
    this.pinchActive = false;
    this.pauseHoldFrames = 0;
    this.prevTwoHandDist = null;
    this.prevTwoHandAngle = null;
    this.prevTwoHandMidX = null;
    this.prevTwoHandMidY = null;
    this.prevScrollY = null;
    this.swipeHistory = [];
    this.lostFrames = 0;
  }

  private smoothLandmarkSet(slot: number, raw: HandLandmarkPoint[]): HandLandmarkPoint[] {
    const prev = this.smoothedHands[slot];
    const alpha = Math.max(0.28, Math.min(0.65, 0.38 * this.sensitivity));
    if (!prev || prev.length !== raw.length) {
      const copy = raw.map((p) => ({ x: p.x, y: p.y, z: p.z }));
      this.smoothedHands[slot] = copy;
      return copy;
    }
    const next = raw.map((p, i) => ({
      x: prev[i].x + (p.x - prev[i].x) * alpha,
      y: prev[i].y + (p.y - prev[i].y) * alpha,
      z: prev[i].z + (p.z - prev[i].z) * alpha,
    }));
    this.smoothedHands[slot] = next;
    return next;
  }

  processHands(params: {
    rawHands: Array<{ handedness: 'Left' | 'Right'; score: number; landmarks: HandLandmarkPoint[] }>;
    videoWidth: number;
    videoHeight: number;
    viewportWidth: number;
    viewportHeight: number;
    mirrorX: boolean;
    nowTs: number;
  }): ArGestureSnapshot {
    const { rawHands, videoWidth, videoHeight, viewportWidth, viewportHeight, mirrorX, nowTs } = params;

    if (!rawHands || rawHands.length === 0) {
      this.lostFrames += 1;
      const wasPinching = this.pinchActive;
      this.pinchActive = false;
      this.pinchHoldFrames = 0;
      this.pauseHoldFrames = 0;
      this.prevTwoHandDist = null;
      this.prevTwoHandAngle = null;
      this.prevTwoHandMidX = null;
      this.prevTwoHandMidY = null;
      this.prevScrollY = null;
      this.swipeHistory = [];
      if (this.lostFrames > 8) {
        this.smoothedHands = [null, null];
      }
      return {
        gesture: wasPinching ? 'pinch_release' : this.paused ? 'paused' : 'none',
        acceptedGesture: this.lastAcceptedGesture,
        acceptedAt: this.lastAcceptedAt,
        ignoredReason: null,
        trackingActive: false,
        paused: this.paused,
        hands: [],
        handCount: 0,
        cursorX: this.smoothCursorX,
        cursorY: this.smoothCursorY,
        deltaX: 0,
        deltaY: 0,
        scaleDelta: 1,
        rotateDelta: 0,
        scrollDeltaY: 0,
        pinchRatio: 1,
        confidence: 0,
        statusMessage:
          this.lostFrames > 15
            ? 'Tracking lost — hold your hand clearly in front of the camera.'
            : 'Show your hand to the camera.',
        timestamp: nowTs,
      };
    }

    this.lostFrames = 0;

    // Build smoothed + viewport-mapped hand data
    const trackedHands: TrackedHandData[] = rawHands.slice(0, 2).map((h, idx) => {
      const smoothed = this.smoothLandmarkSet(idx, h.landmarks);
      const viewportLandmarks = smoothed.map((pt) =>
        mapNormalizedLandmarkToViewport(pt, videoWidth, videoHeight, viewportWidth, viewportHeight, mirrorX)
      );
      return {
        handedness: h.handedness,
        score: h.score,
        landmarks: smoothed,
        viewportLandmarks,
      };
    });

    const primary = trackedHands[0];
    const pose0 = analyzeHandPose(primary.landmarks, this.sensitivity);

    // Cursor anchored to index fingertip (8) when pointing/pinching, or palm center (9) for open palm
    const anchor = pose0.indexExtended || pose0.isPinching ? primary.viewportLandmarks[8] : primary.viewportLandmarks[9];
    const cursorAlpha = Math.max(0.28, Math.min(0.6, 0.42 * this.sensitivity));
    this.prevCursorX = this.smoothCursorX;
    this.prevCursorY = this.smoothCursorY;
    this.smoothCursorX += (anchor.x - this.smoothCursorX) * cursorAlpha;
    this.smoothCursorY += (anchor.y - this.smoothCursorY) * cursorAlpha;
    const deltaX = this.smoothCursorX - this.prevCursorX;
    const deltaY = this.smoothCursorY - this.prevCursorY;

    // 10. Designated Pause Toggle Gesture (3-finger hold: index+middle+ring extended, pinky curled, not pinching)
    // Always listened to even when paused so user can resume hands-free!
    const isPausePose =
      trackedHands.length === 1 &&
      !pose0.isPinching &&
      pose0.indexExtended &&
      pose0.middleExtended &&
      pose0.ringExtended &&
      !pose0.pinkyExtended;

    if (isPausePose) {
      this.pauseHoldFrames += 1;
      if (this.pauseHoldFrames >= 10 && nowTs - this.lastPauseToggleAt > 1400) {
        this.lastPauseToggleAt = nowTs;
        this.pauseHoldFrames = 0;
        this.paused = !this.paused;
        this.lastAcceptedGesture = 'pause_toggle';
        this.lastAcceptedAt = nowTs;
        return {
          gesture: 'pause_toggle',
          acceptedGesture: 'pause_toggle',
          acceptedAt: nowTs,
          ignoredReason: null,
          trackingActive: true,
          paused: this.paused,
          hands: trackedHands,
          handCount: 1,
          cursorX: this.smoothCursorX,
          cursorY: this.smoothCursorY,
          deltaX: 0,
          deltaY: 0,
          scaleDelta: 1,
          rotateDelta: 0,
          scrollDeltaY: 0,
          pinchRatio: pose0.pinchRatio,
          confidence: primary.score,
          statusMessage: this.paused ? 'Gestures paused (3-finger hold to resume)' : 'Gestures resumed',
          timestamp: nowTs,
        };
      }
    } else {
      this.pauseHoldFrames = 0;
    }

    if (this.paused) {
      return {
        gesture: 'paused',
        acceptedGesture: this.lastAcceptedGesture,
        acceptedAt: this.lastAcceptedAt,
        ignoredReason: 'Gesture interaction is paused',
        trackingActive: true,
        paused: true,
        hands: trackedHands,
        handCount: trackedHands.length as 1 | 2,
        cursorX: this.smoothCursorX,
        cursorY: this.smoothCursorY,
        deltaX: 0,
        deltaY: 0,
        scaleDelta: 1,
        rotateDelta: 0,
        scrollDeltaY: 0,
        pinchRatio: pose0.pinchRatio,
        confidence: primary.score,
        statusMessage: 'Gestures paused — hold 3 fingers or tap Resume.',
        timestamp: nowTs,
      };
    }

    // 6 & 7. Two-Hand Gestures (takes strict priority so two-hand scaling never triggers single-hand pinch click!)
    if (trackedHands.length === 2) {
      this.pinchActive = false;
      this.pinchHoldFrames = 0;
      this.prevScrollY = null;
      this.swipeHistory = [];

      const handA = trackedHands[0];
      const handB = trackedHands[1];
      const poseB = analyzeHandPose(handB.landmarks, this.sensitivity);

      const pA = handA.viewportLandmarks[9];
      const pB = handB.viewportLandmarks[9];
      const curDist = Math.max(0.04, dist2D(pA, pB));
      const curAngle = Math.atan2(pB.y - pA.y, pB.x - pA.x);
      const midX = (pA.x + pB.x) / 2;
      const midY = (pA.y + pB.y) / 2;

      let gesture: ArGestureKind = 'open_palm';
      let scaleDelta = 1;
      let rotateDelta = 0;
      let moveDx = 0;
      let moveDy = 0;
      let statusMessage = 'Two hands detected — spread to resize or rotate together.';

      if (this.prevTwoHandDist !== null && this.prevTwoHandAngle !== null) {
        const rawScale = curDist / this.prevTwoHandDist;
        let rawAngleDelta = curAngle - this.prevTwoHandAngle;
        if (rawAngleDelta > Math.PI) rawAngleDelta -= Math.PI * 2;
        if (rawAngleDelta < -Math.PI) rawAngleDelta += Math.PI * 2;

        moveDx = this.prevTwoHandMidX !== null ? midX - this.prevTwoHandMidX : 0;
        moveDy = this.prevTwoHandMidY !== null ? midY - this.prevTwoHandMidY : 0;

        const bothPinchOrSpread = (pose0.isPinching && poseB.isPinching) || Math.abs(rawScale - 1) > 0.025;
        if (bothPinchOrSpread && Math.abs(rawScale - 1) > 0.018) {
          gesture = 'two_hand_scale';
          scaleDelta = Math.max(0.86, Math.min(1.16, rawScale));
          this.lastAcceptedGesture = 'two_hand_scale';
          this.lastAcceptedAt = nowTs;
          statusMessage = scaleDelta > 1 ? 'Two-hand spread — scaling up' : 'Two-hand pinch — scaling down';
        } else if (Math.abs(rawAngleDelta) > 0.025 || Math.hypot(moveDx, moveDy) > 0.012) {
          gesture = 'two_hand_rotate';
          rotateDelta = Math.max(-0.28, Math.min(0.28, rawAngleDelta));
          this.lastAcceptedGesture = 'two_hand_rotate';
          this.lastAcceptedAt = nowTs;
          statusMessage = 'Two-hand movement — rotating object';
        }
      }

      this.prevTwoHandDist = curDist;
      this.prevTwoHandAngle = curAngle;
      this.prevTwoHandMidX = midX;
      this.prevTwoHandMidY = midY;

      return {
        gesture,
        acceptedGesture: this.lastAcceptedGesture,
        acceptedAt: this.lastAcceptedAt,
        ignoredReason: null,
        trackingActive: true,
        paused: false,
        hands: trackedHands,
        handCount: 2,
        cursorX: midX,
        cursorY: midY,
        deltaX: moveDx,
        deltaY: moveDy,
        scaleDelta,
        rotateDelta,
        scrollDeltaY: 0,
        pinchRatio: (pose0.pinchRatio + poseB.pinchRatio) / 2,
        confidence: (handA.score + handB.score) / 2,
        statusMessage,
        timestamp: nowTs,
      };
    }

    // Clear two-hand history when back to 1 hand
    this.prevTwoHandDist = null;
    this.prevTwoHandAngle = null;
    this.prevTwoHandMidX = null;
    this.prevTwoHandMidY = null;

    // 5. Closed Fist (all 4 fingers folded + thumb folded) — freeze/pause manipulation
    const isClosedFist =
      !pose0.indexExtended &&
      !pose0.middleExtended &&
      !pose0.ringExtended &&
      !pose0.pinkyExtended &&
      !pose0.isPinching;

    if (isClosedFist) {
      const wasPinching = this.pinchActive;
      this.pinchActive = false;
      this.pinchHoldFrames = 0;
      this.prevScrollY = null;
      this.swipeHistory = [];
      this.lastAcceptedGesture = 'closed_fist';
      this.lastAcceptedAt = nowTs;
      return {
        gesture: wasPinching ? 'pinch_release' : 'closed_fist',
        acceptedGesture: 'closed_fist',
        acceptedAt: nowTs,
        ignoredReason: null,
        trackingActive: true,
        paused: false,
        hands: trackedHands,
        handCount: 1,
        cursorX: this.smoothCursorX,
        cursorY: this.smoothCursorY,
        deltaX: 0,
        deltaY: 0,
        scaleDelta: 1,
        rotateDelta: 0,
        scrollDeltaY: 0,
        pinchRatio: pose0.pinchRatio,
        confidence: primary.score,
        statusMessage: 'Closed fist — manipulation frozen',
        timestamp: nowTs,
      };
    }

    // 2 & 3. Thumb + Index Pinch (click vs drag with stability, cooldown, and release)
    if (pose0.isPinching) {
      this.prevScrollY = null;
      this.swipeHistory = [];
      this.pinchHoldFrames += 1;

      if (!this.pinchActive) {
        if (this.pinchHoldFrames >= 3) {
          this.pinchActive = true;
          this.pinchOriginX = this.smoothCursorX;
          this.pinchOriginY = this.smoothCursorY;
          if (nowTs - this.lastPinchClickAt > 520) {
            this.lastPinchClickAt = nowTs;
            this.lastAcceptedGesture = 'pinch';
            this.lastAcceptedAt = nowTs;
            return {
              gesture: 'pinch',
              acceptedGesture: 'pinch',
              acceptedAt: nowTs,
              ignoredReason: null,
              trackingActive: true,
              paused: false,
              hands: trackedHands,
              handCount: 1,
              cursorX: this.smoothCursorX,
              cursorY: this.smoothCursorY,
              deltaX: 0,
              deltaY: 0,
              scaleDelta: 1,
              rotateDelta: 0,
              scrollDeltaY: 0,
              pinchRatio: pose0.pinchRatio,
              confidence: primary.score,
              statusMessage: 'Pinch select accepted',
              timestamp: nowTs,
            };
          }
          return {
            gesture: 'point',
            acceptedGesture: this.lastAcceptedGesture,
            acceptedAt: this.lastAcceptedAt,
            ignoredReason: 'Pinch cooldown active',
            trackingActive: true,
            paused: false,
            hands: trackedHands,
            handCount: 1,
            cursorX: this.smoothCursorX,
            cursorY: this.smoothCursorY,
            deltaX: 0,
            deltaY: 0,
            scaleDelta: 1,
            rotateDelta: 0,
            scrollDeltaY: 0,
            pinchRatio: pose0.pinchRatio,
            confidence: primary.score,
            statusMessage: 'Pinch held (cooldown)',
            timestamp: nowTs,
          };
        }
        return {
          gesture: 'point',
          acceptedGesture: this.lastAcceptedGesture,
          acceptedAt: this.lastAcceptedAt,
          ignoredReason: 'Stabilizing pinch...',
          trackingActive: true,
          paused: false,
          hands: trackedHands,
          handCount: 1,
          cursorX: this.smoothCursorX,
          cursorY: this.smoothCursorY,
          deltaX: 0,
          deltaY: 0,
          scaleDelta: 1,
          rotateDelta: 0,
          scrollDeltaY: 0,
          pinchRatio: pose0.pinchRatio,
          confidence: primary.score,
          statusMessage: 'Hold pinch briefly to select',
          timestamp: nowTs,
        };
      }

      // Already pinching: transition to pinch_drag once moved or held >= 6 frames
      const movedFromOrigin = Math.hypot(
        this.smoothCursorX - this.pinchOriginX,
        this.smoothCursorY - this.pinchOriginY
      );
      if (this.pinchHoldFrames >= 6 || movedFromOrigin > 0.025) {
        this.lastAcceptedGesture = 'pinch_drag';
        this.lastAcceptedAt = nowTs;
        return {
          gesture: 'pinch_drag',
          acceptedGesture: 'pinch_drag',
          acceptedAt: nowTs,
          ignoredReason: null,
          trackingActive: true,
          paused: false,
          hands: trackedHands,
          handCount: 1,
          cursorX: this.smoothCursorX,
          cursorY: this.smoothCursorY,
          deltaX,
          deltaY,
          scaleDelta: 1,
          rotateDelta: 0,
          scrollDeltaY: 0,
          pinchRatio: pose0.pinchRatio,
          confidence: primary.score,
          statusMessage: 'Pinch & drag — moving object',
          timestamp: nowTs,
        };
      }
    } else if (this.pinchActive) {
      // Explicit pinch release event completes drag cleanly
      this.pinchActive = false;
      this.pinchHoldFrames = 0;
      return {
        gesture: 'pinch_release',
        acceptedGesture: this.lastAcceptedGesture,
        acceptedAt: this.lastAcceptedAt,
        ignoredReason: null,
        trackingActive: true,
        paused: false,
        hands: trackedHands,
        handCount: 1,
        cursorX: this.smoothCursorX,
        cursorY: this.smoothCursorY,
        deltaX: 0,
        deltaY: 0,
        scaleDelta: 1,
        rotateDelta: 0,
        scrollDeltaY: 0,
        pinchRatio: pose0.pinchRatio,
        confidence: primary.score,
        statusMessage: 'Pinch released',
        timestamp: nowTs,
      };
    } else {
      this.pinchHoldFrames = 0;
    }

    // 9. Two-Finger Scroll (index + middle extended, ring + pinky folded)
    const isTwoFingerScroll =
      pose0.indexExtended && pose0.middleExtended && !pose0.ringExtended && !pose0.pinkyExtended;

    if (isTwoFingerScroll) {
      this.swipeHistory = [];
      const curY = (primary.viewportLandmarks[8].y + primary.viewportLandmarks[12].y) / 2;
      const scrollDeltaY = this.prevScrollY !== null ? (curY - this.prevScrollY) * 650 : 0;
      this.prevScrollY = curY;
      this.lastAcceptedGesture = 'two_finger_scroll';
      this.lastAcceptedAt = nowTs;
      return {
        gesture: 'two_finger_scroll',
        acceptedGesture: 'two_finger_scroll',
        acceptedAt: nowTs,
        ignoredReason: null,
        trackingActive: true,
        paused: false,
        hands: trackedHands,
        handCount: 1,
        cursorX: this.smoothCursorX,
        cursorY: this.smoothCursorY,
        deltaX,
        deltaY,
        scaleDelta: 1,
        rotateDelta: 0,
        scrollDeltaY,
        pinchRatio: pose0.pinchRatio,
        confidence: primary.score,
        statusMessage: 'Two-finger scroll active',
        timestamp: nowTs,
      };
    }
    this.prevScrollY = null;

    // 4 & 8. Open Palm + Horizontal Swipe Detection
    const isOpenPalm =
      pose0.indexExtended && pose0.middleExtended && pose0.ringExtended && pose0.pinkyExtended;

    if (isOpenPalm) {
      const palmX = primary.viewportLandmarks[9].x;
      this.swipeHistory.push({ x: palmX, t: nowTs });
      this.swipeHistory = this.swipeHistory.filter((s) => nowTs - s.t <= 360);

      if (this.swipeHistory.length >= 4 && nowTs - this.lastSwipeAt > 780) {
        const oldest = this.swipeHistory[0];
        const dxSwipe = palmX - oldest.x;
        const dtSwipe = Math.max(1, nowTs - oldest.t);
        const swipeThreshold = 0.22 / Math.max(0.75, this.sensitivity);

        if (Math.abs(dxSwipe) > swipeThreshold && dtSwipe <= 360) {
          this.lastSwipeAt = nowTs;
          this.swipeHistory = [];
          const swipeKind: ArGestureKind = dxSwipe > 0 ? 'swipe_right' : 'swipe_left';
          this.lastAcceptedGesture = swipeKind;
          this.lastAcceptedAt = nowTs;
          return {
            gesture: swipeKind,
            acceptedGesture: swipeKind,
            acceptedAt: nowTs,
            ignoredReason: null,
            trackingActive: true,
            paused: false,
            hands: trackedHands,
            handCount: 1,
            cursorX: this.smoothCursorX,
            cursorY: this.smoothCursorY,
            deltaX: dxSwipe,
            deltaY: 0,
            scaleDelta: 1,
            rotateDelta: 0,
            scrollDeltaY: 0,
            pinchRatio: pose0.pinchRatio,
            confidence: primary.score,
            statusMessage: swipeKind === 'swipe_right' ? 'Swipe right recognized' : 'Swipe left recognized',
            timestamp: nowTs,
          };
        }
      }

      return {
        gesture: 'open_palm',
        acceptedGesture: this.lastAcceptedGesture,
        acceptedAt: this.lastAcceptedAt,
        ignoredReason: null,
        trackingActive: true,
        paused: false,
        hands: trackedHands,
        handCount: 1,
        cursorX: this.smoothCursorX,
        cursorY: this.smoothCursorY,
        deltaX,
        deltaY,
        scaleDelta: 1,
        rotateDelta: 0,
        scrollDeltaY: 0,
        pinchRatio: pose0.pinchRatio,
        confidence: primary.score,
        statusMessage: 'Open palm — hand interaction mode active',
        timestamp: nowTs,
      };
    }

    this.swipeHistory = [];

    // 1. Index Finger Pointing (AR cursor)
    if (pose0.indexExtended && !pose0.middleExtended && !pose0.ringExtended && !pose0.pinkyExtended) {
      return {
        gesture: 'point',
        acceptedGesture: this.lastAcceptedGesture,
        acceptedAt: this.lastAcceptedAt,
        ignoredReason: null,
        trackingActive: true,
        paused: false,
        hands: trackedHands,
        handCount: 1,
        cursorX: this.smoothCursorX,
        cursorY: this.smoothCursorY,
        deltaX,
        deltaY,
        scaleDelta: 1,
        rotateDelta: 0,
        scrollDeltaY: 0,
        pinchRatio: pose0.pinchRatio,
        confidence: primary.score,
        statusMessage: 'Pointing — AR cursor tracking index fingertip',
        timestamp: nowTs,
      };
    }

    return {
      gesture: 'point',
      acceptedGesture: this.lastAcceptedGesture,
      acceptedAt: this.lastAcceptedAt,
      ignoredReason: 'Neutral hand pose',
      trackingActive: true,
      paused: false,
      hands: trackedHands,
      handCount: 1,
      cursorX: this.smoothCursorX,
      cursorY: this.smoothCursorY,
      deltaX,
      deltaY,
      scaleDelta: 1,
      rotateDelta: 0,
      scrollDeltaY: 0,
      pinchRatio: pose0.pinchRatio,
      confidence: primary.score,
      statusMessage: 'Hand detected — point, pinch, open palm, or close fist',
      timestamp: nowTs,
    };
  }
}

// Singleton MediaPipe HandLandmarker loader so navigating between AR stages reuses the loaded model
let sharedLandmarkerPromise: Promise<HandLandmarker> | null = null;
let sharedLandmarkerInstance: HandLandmarker | null = null;

const MEDIAPIPE_WASM_CANDIDATES = [
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm',
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm',
];

const HAND_LANDMARKER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export async function loadSharedHandLandmarker(): Promise<HandLandmarker> {
  if (sharedLandmarkerInstance) return sharedLandmarkerInstance;
  if (sharedLandmarkerPromise) return sharedLandmarkerPromise;

  sharedLandmarkerPromise = (async () => {
    let lastError: unknown = null;
    for (const wasmBase of MEDIAPIPE_WASM_CANDIDATES) {
      try {
        const vision = await FilesetResolver.forVisionTasks(wasmBase);
        for (const delegate of ['GPU', 'CPU'] as const) {
          try {
            const landmarker = await HandLandmarker.createFromOptions(vision, {
              baseOptions: {
                modelAssetPath: HAND_LANDMARKER_MODEL_URL,
                delegate,
              },
              runningMode: 'VIDEO',
              numHands: 2,
              minHandDetectionConfidence: 0.55,
              minHandPresenceConfidence: 0.5,
              minTrackingConfidence: 0.5,
            });
            sharedLandmarkerInstance = landmarker;
            return landmarker;
          } catch (delegateErr) {
            lastError = delegateErr;
          }
        }
      } catch (wasmErr) {
        lastError = wasmErr;
      }
    }
    sharedLandmarkerPromise = null;
    throw lastError instanceof Error
      ? lastError
      : new Error('Could not initialize MediaPipe Hand Landmarker in this browser.');
  })();

  return sharedLandmarkerPromise;
}

export function disposeSharedHandLandmarker(): void {
  if (sharedLandmarkerInstance) {
    try {
      sharedLandmarkerInstance.close();
    } catch {
      // Ignore close error
    }
    sharedLandmarkerInstance = null;
    sharedLandmarkerPromise = null;
  }
}

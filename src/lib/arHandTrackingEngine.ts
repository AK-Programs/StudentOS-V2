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
import { DEFAULT_AR_CALIBRATION, type ArGestureCalibration } from './arWorkspaceStore';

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
  | 'two_hand_lock'
  | 'two_hand_unlock'
  | 'swipe_left'
  | 'swipe_right'
  | 'two_finger_scroll'
  | 'pause_toggle'
  | 'paused';

export type ArTransformState =
  | 'idle'
  | 'one_hand'
  | 'two_hand'
  | 'lock_pending'
  | 'locked'
  | 'unlock_pending'
  | 'tracking_lost';

export interface ArGestureSnapshot {
  gesture: ArGestureKind;
  acceptedGesture: ArGestureKind | null;
  acceptedAt: number;
  ignoredReason: string | null;
  trackingActive: boolean;
  paused: boolean;
  transformState: ArTransformState;
  transformLocked: boolean;
  lockProgress: number; // 0..1 visual progress while locking or unlocking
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
  transformState: 'idle',
  transformLocked: false,
  lockProgress: 0,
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
export function analyzeHandPose(
  landmarks: HandLandmarkPoint[],
  sensitivityOrPinchThreshold = 1.0,
  explicitPinchThreshold?: number
): FingerStates {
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
  const pinchThreshold =
    typeof explicitPinchThreshold === 'number'
      ? explicitPinchThreshold
      : sensitivityOrPinchThreshold >= 0.15 && sensitivityOrPinchThreshold <= 0.6
      ? sensitivityOrPinchThreshold
      : 0.34 + (sensitivityOrPinchThreshold - 1.0) * 0.08;
  const isPinching = pinchRatio < Math.max(0.15, Math.min(0.65, pinchThreshold));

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

function isHandClosedFist(pose: FingerStates): boolean {
  return (
    !pose.indexExtended &&
    !pose.middleExtended &&
    !pose.ringExtended &&
    !pose.pinkyExtended &&
    !pose.isPinching
  );
}

function isHandOpenPalm(pose: FingerStates): boolean {
  return pose.indexExtended && pose.middleExtended && pose.ringExtended && pose.pinkyExtended && !pose.isPinching;
}

/**
 * Centralized, stateful, strictly non-overlapping 10-gesture recognizer + Two-Hand Transform Lock State Machine.
 * Takes real 21-landmark hand frames, applies temporal stability, EMA smoothing,
 * calibration thresholds, cooldowns, release events, and persistent two-hand transform lock.
 */
export class ArLandmarkGestureClassifier {
  private calibration: ArGestureCalibration = { ...DEFAULT_AR_CALIBRATION };
  private paused = false;

  // Explicit Transform Lock state machine
  private transformLocked = false;
  private transformState: ArTransformState = 'idle';
  private lockHoldFrames = 0;
  private unlockHoldFrames = 0;
  private lockCooldownUntil = 0;
  private twoHandGapFrames = 0;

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

  constructor(options?: { sensitivity?: number; calibration?: Partial<ArGestureCalibration> }) {
    if (typeof options?.sensitivity === 'number') {
      this.setSensitivity(options.sensitivity);
    }
    if (options?.calibration) {
      this.setCalibration(options.calibration);
    }
  }

  setSensitivity(val: number) {
    this.calibration.pointerSensitivity = Math.max(0.5, Math.min(1.8, val));
  }

  setCalibration(next: Partial<ArGestureCalibration>) {
    this.calibration = {
      pointerSensitivity: Math.max(0.5, Math.min(1.8, next.pointerSensitivity ?? this.calibration.pointerSensitivity)),
      pinchThreshold: Math.max(0.24, Math.min(0.46, next.pinchThreshold ?? this.calibration.pinchThreshold)),
      gestureSmoothing: Math.max(0.2, Math.min(0.8, next.gestureSmoothing ?? this.calibration.gestureSmoothing)),
      scrollSensitivity: Math.max(0.5, Math.min(2.0, next.scrollSensitivity ?? this.calibration.scrollSensitivity)),
      transformSensitivity: Math.max(0.5, Math.min(2.0, next.transformSensitivity ?? this.calibration.transformSensitivity)),
      gestureCooldownMs: Math.max(250, Math.min(900, next.gestureCooldownMs ?? this.calibration.gestureCooldownMs)),
    };
  }

  getCalibration(): ArGestureCalibration {
    return { ...this.calibration };
  }

  setPaused(next: boolean) {
    this.paused = next;
  }

  isPaused(): boolean {
    return this.paused;
  }

  isTransformLocked(): boolean {
    return this.transformLocked;
  }

  getTransformState(): ArTransformState {
    return this.transformState;
  }

  getTransformStatus(): { transformState: ArTransformState; transformLocked: boolean } {
    return {
      transformState: this.transformState,
      transformLocked: this.transformLocked,
    };
  }

  lockTransform(nowTs = Date.now()) {
    this.transformLocked = true;
    this.transformState = 'locked';
    this.lockHoldFrames = 0;
    this.unlockHoldFrames = 0;
    this.lockCooldownUntil = nowTs + 400;
    this.prevTwoHandDist = null;
    this.prevTwoHandAngle = null;
    this.prevTwoHandMidX = null;
    this.prevTwoHandMidY = null;
  }

  unlockTransform(nowTs = Date.now()) {
    this.transformLocked = false;
    this.transformState = 'idle';
    this.lockHoldFrames = 0;
    this.unlockHoldFrames = 0;
    this.lockCooldownUntil = nowTs + 400;
    this.prevTwoHandDist = null;
    this.prevTwoHandAngle = null;
    this.prevTwoHandMidX = null;
    this.prevTwoHandMidY = null;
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
    this.twoHandGapFrames = 0;
    this.prevScrollY = null;
    this.swipeHistory = [];
    this.lostFrames = 0;
    this.lockHoldFrames = 0;
    this.unlockHoldFrames = 0;
    if (!this.transformLocked) {
      this.transformState = 'idle';
    }
  }

  private smoothLandmarkSet(slot: number, raw: HandLandmarkPoint[]): HandLandmarkPoint[] {
    const prev = this.smoothedHands[slot];
    const alpha = Math.max(0.2, Math.min(0.8, this.calibration.gestureSmoothing * this.calibration.pointerSensitivity));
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

    const buildSnap = (
      overrides: Partial<ArGestureSnapshot> & Pick<ArGestureSnapshot, 'gesture' | 'trackingActive' | 'statusMessage'>
    ): ArGestureSnapshot => ({
      acceptedGesture: this.lastAcceptedGesture,
      acceptedAt: this.lastAcceptedAt,
      ignoredReason: null,
      paused: this.paused,
      transformState: this.transformState,
      transformLocked: this.transformLocked,
      lockProgress: 0,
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
      timestamp: nowTs,
      ...overrides,
    });

    if (!rawHands || rawHands.length === 0) {
      this.lostFrames += 1;
      const wasPinching = this.pinchActive;
      this.pinchActive = false;
      this.pinchHoldFrames = 0;
      this.pauseHoldFrames = 0;
      this.lockHoldFrames = 0;
      this.unlockHoldFrames = 0;
      this.twoHandGapFrames += 1;
      if (this.twoHandGapFrames > 3) {
        this.prevTwoHandDist = null;
        this.prevTwoHandAngle = null;
        this.prevTwoHandMidX = null;
        this.prevTwoHandMidY = null;
      }
      this.prevScrollY = null;
      this.swipeHistory = [];
      if (this.lostFrames > 8) {
        this.smoothedHands = [null, null];
      }
      // Critical invariant: if transform is LOCKED, keep transformState = 'locked' even when hands leave camera!
      this.transformState = this.transformLocked
        ? 'locked'
        : this.lostFrames > 8
          ? 'tracking_lost'
          : 'idle';

      return buildSnap({
        gesture: wasPinching ? 'pinch_release' : this.paused ? 'paused' : 'none',
        trackingActive: false,
        statusMessage: this.transformLocked
          ? 'Transform Locked — hands out of frame (hold both open palms or tap Unlock).'
          : this.lostFrames > 15
            ? 'Tracking lost — hold your hand clearly in front of the camera.'
            : 'Show your hand to the camera.',
      });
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
    const effectivePinchThresh =
      this.calibration.pinchThreshold + (this.calibration.pointerSensitivity - 1.0) * 0.05;
    const pose0 = analyzeHandPose(primary.landmarks, this.calibration.pointerSensitivity, effectivePinchThresh);

    // Cursor anchored to index fingertip (8) when pointing/pinching, or palm center (9) for open palm
    const anchor = pose0.indexExtended || pose0.isPinching ? primary.viewportLandmarks[8] : primary.viewportLandmarks[9];
    const cursorAlpha = Math.max(0.22, Math.min(0.72, this.calibration.gestureSmoothing * this.calibration.pointerSensitivity));
    this.prevCursorX = this.smoothCursorX;
    this.prevCursorY = this.smoothCursorY;
    this.smoothCursorX += (anchor.x - this.smoothCursorX) * cursorAlpha;
    this.smoothCursorY += (anchor.y - this.smoothCursorY) * cursorAlpha;
    const deltaX = this.smoothCursorX - this.prevCursorX;
    const deltaY = this.smoothCursorY - this.prevCursorY;

    // 10. Designated Pause Toggle Gesture (3-finger hold: index+middle+ring extended, pinky curled, not pinching)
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
        return buildSnap({
          gesture: 'pause_toggle',
          acceptedGesture: 'pause_toggle',
          acceptedAt: nowTs,
          trackingActive: true,
          paused: this.paused,
          hands: trackedHands,
          handCount: 1,
          pinchRatio: pose0.pinchRatio,
          confidence: primary.score,
          statusMessage: this.paused ? 'Gestures paused (3-finger hold to resume)' : 'Gestures resumed',
        });
      }
    } else {
      this.pauseHoldFrames = 0;
    }

    if (this.paused) {
      return buildSnap({
        gesture: 'paused',
        ignoredReason: 'Gesture interaction is paused',
        trackingActive: true,
        paused: true,
        hands: trackedHands,
        handCount: trackedHands.length as 1 | 2,
        pinchRatio: pose0.pinchRatio,
        confidence: primary.score,
        statusMessage: 'Gestures paused — hold 3 fingers or tap Resume.',
      });
    }

    // 6, 7 & Transform Lock State Machine (Two-Hand Priority)
    if (trackedHands.length === 2) {
      this.twoHandGapFrames = 0;
      this.pinchActive = false;
      this.pinchHoldFrames = 0;
      this.prevScrollY = null;
      this.swipeHistory = [];

      const handA = trackedHands[0];
      const handB = trackedHands[1];
      const poseB = analyzeHandPose(handB.landmarks, this.calibration.pointerSensitivity, effectivePinchThresh);

      const pA = handA.viewportLandmarks[9];
      const pB = handB.viewportLandmarks[9];
      const curDist = Math.max(0.04, dist2D(pA, pB));
      const curAngle = Math.atan2(pB.y - pA.y, pB.x - pA.x);
      const midX = (pA.x + pB.x) / 2;
      const midY = (pA.y + pB.y) / 2;
      const avgConf = (handA.score + handB.score) / 2;
      const avgPinch = (pose0.pinchRatio + poseB.pinchRatio) / 2;

      const bothFists = isHandClosedFist(pose0) && isHandClosedFist(poseB);
      const bothOpenPalms = isHandOpenPalm(pose0) && isHandOpenPalm(poseB);

      // A. Locked state handling — freeze ALL two-hand transforms until deliberate unlock!
      if (this.transformLocked) {
        this.prevTwoHandDist = null;
        this.prevTwoHandAngle = null;
        this.prevTwoHandMidX = null;
        this.prevTwoHandMidY = null;
        this.lockHoldFrames = 0;

        if (bothOpenPalms && nowTs >= this.lockCooldownUntil && avgConf >= 0.45) {
          this.unlockHoldFrames += 1;
          const progress = Math.min(1, this.unlockHoldFrames / 8);
          if (this.unlockHoldFrames >= 8) {
            this.unlockTransform(nowTs);
            this.lastAcceptedGesture = 'two_hand_unlock';
            this.lastAcceptedAt = nowTs;
            return buildSnap({
              gesture: 'two_hand_unlock',
              acceptedGesture: 'two_hand_unlock',
              acceptedAt: nowTs,
              trackingActive: true,
              transformState: 'idle',
              transformLocked: false,
              lockProgress: 0,
              hands: trackedHands,
              handCount: 2,
              cursorX: midX,
              cursorY: midY,
              pinchRatio: avgPinch,
              confidence: avgConf,
              statusMessage: 'Transform Unlocked — two-hand controls active',
            });
          }
          this.transformState = 'unlock_pending';
          return buildSnap({
            gesture: 'open_palm',
            trackingActive: true,
            transformState: 'unlock_pending',
            transformLocked: true,
            lockProgress: progress,
            hands: trackedHands,
            handCount: 2,
            cursorX: midX,
            cursorY: midY,
            pinchRatio: avgPinch,
            confidence: avgConf,
            statusMessage: 'Hold both open palms steady to unlock transform...',
          });
        }

        this.unlockHoldFrames = 0;
        this.transformState = 'locked';
        return buildSnap({
          gesture: bothFists ? 'closed_fist' : 'none',
          ignoredReason: 'Transform is locked',
          trackingActive: true,
          transformState: 'locked',
          transformLocked: true,
          lockProgress: 1,
          hands: trackedHands,
          handCount: 2,
          cursorX: midX,
          cursorY: midY,
          pinchRatio: avgPinch,
          confidence: avgConf,
          statusMessage: 'Transform Locked — hold both open palms or tap Unlock',
        });
      }

      // B. Detect Both Closed Fists -> lock_pending -> locked (never triggers scale/rotate!)
      if (bothFists && nowTs >= this.lockCooldownUntil && avgConf >= 0.45) {
        this.lockHoldFrames += 1;
        // Stop active transforms immediately during lock detection so pose transition never shifts the object
        this.prevTwoHandDist = null;
        this.prevTwoHandAngle = null;
        this.prevTwoHandMidX = null;
        this.prevTwoHandMidY = null;

        const progress = Math.min(1, this.lockHoldFrames / 4);
        if (this.lockHoldFrames >= 4) {
          this.lockTransform(nowTs);
          this.lastAcceptedGesture = 'two_hand_lock';
          this.lastAcceptedAt = nowTs;
          return buildSnap({
            gesture: 'two_hand_lock',
            acceptedGesture: 'two_hand_lock',
            acceptedAt: nowTs,
            trackingActive: true,
            transformState: 'locked',
            transformLocked: true,
            lockProgress: 1,
            hands: trackedHands,
            handCount: 2,
            cursorX: midX,
            cursorY: midY,
            pinchRatio: avgPinch,
            confidence: avgConf,
            statusMessage: 'Transform Locked — safe to move hands away',
          });
        }

        this.transformState = 'lock_pending';
        return buildSnap({
          gesture: 'closed_fist',
          trackingActive: true,
          transformState: 'lock_pending',
          transformLocked: false,
          lockProgress: progress,
          hands: trackedHands,
          handCount: 2,
          cursorX: midX,
          cursorY: midY,
          pinchRatio: avgPinch,
          confidence: avgConf,
          statusMessage: 'Holding both fists — locking transform...',
        });
      }

      this.lockHoldFrames = 0;
      this.transformState = 'two_hand';

      let gesture: ArGestureKind = 'open_palm';
      let scaleDelta = 1;
      let rotateDelta = 0;
      let moveDx = 0;
      let moveDy = 0;
      let statusMessage = 'Two hands detected — spread to scale, tilt to rotate, or make two fists to lock.';
      const tSens = this.calibration.transformSensitivity;

      if (this.prevTwoHandDist !== null && this.prevTwoHandAngle !== null) {
        const rawScale = curDist / this.prevTwoHandDist;
        let rawAngleDelta = curAngle - this.prevTwoHandAngle;
        if (rawAngleDelta > Math.PI) rawAngleDelta -= Math.PI * 2;
        if (rawAngleDelta < -Math.PI) rawAngleDelta += Math.PI * 2;

        moveDx = this.prevTwoHandMidX !== null ? (midX - this.prevTwoHandMidX) * tSens : 0;
        moveDy = this.prevTwoHandMidY !== null ? (midY - this.prevTwoHandMidY) * tSens : 0;

        // Guard against impossible single-frame jumps when hands teleport
        const scaledStep = 1 + (rawScale - 1) * tSens;
        const clampedScale = Math.max(0.86, Math.min(1.16, scaledStep));
        const clampedAngle = Math.max(-0.28, Math.min(0.28, rawAngleDelta * tSens));

        const bothPinchOrSpread = (pose0.isPinching && poseB.isPinching) || Math.abs(rawScale - 1) > 0.025;
        if (bothPinchOrSpread && Math.abs(rawScale - 1) > 0.018) {
          gesture = 'two_hand_scale';
          scaleDelta = clampedScale;
          if (Math.abs(clampedAngle) > 0.04) rotateDelta = clampedAngle * 0.5;
          this.lastAcceptedGesture = 'two_hand_scale';
          this.lastAcceptedAt = nowTs;
          statusMessage = scaleDelta > 1 ? 'Two-hand spread — scaling up' : 'Two-hand pinch — scaling down';
        } else if (Math.abs(rawAngleDelta) > 0.025 || Math.hypot(moveDx, moveDy) > 0.012) {
          gesture = 'two_hand_rotate';
          rotateDelta = clampedAngle;
          this.lastAcceptedGesture = 'two_hand_rotate';
          this.lastAcceptedAt = nowTs;
          statusMessage = 'Two-hand movement — rotating & positioning object';
        }
      }

      this.prevTwoHandDist = curDist;
      this.prevTwoHandAngle = curAngle;
      this.prevTwoHandMidX = midX;
      this.prevTwoHandMidY = midY;

      return buildSnap({
        gesture,
        trackingActive: true,
        transformState: 'two_hand',
        hands: trackedHands,
        handCount: 2,
        cursorX: midX,
        cursorY: midY,
        deltaX: moveDx,
        deltaY: moveDy,
        scaleDelta,
        rotateDelta,
        pinchRatio: avgPinch,
        confidence: avgConf,
        statusMessage,
      });
    }

    // Clear two-hand history cleanly after brief gap tolerance
    this.twoHandGapFrames += 1;
    if (this.twoHandGapFrames > 2) {
      this.prevTwoHandDist = null;
      this.prevTwoHandAngle = null;
      this.prevTwoHandMidX = null;
      this.prevTwoHandMidY = null;
    }
    this.lockHoldFrames = 0;
    this.unlockHoldFrames = 0;
    this.transformState = this.transformLocked ? 'locked' : 'one_hand';

    // 5. Closed Fist (all 4 fingers folded + thumb folded) — single-hand freeze manipulation
    if (isHandClosedFist(pose0)) {
      const wasPinching = this.pinchActive;
      this.pinchActive = false;
      this.pinchHoldFrames = 0;
      this.prevScrollY = null;
      this.swipeHistory = [];
      this.lastAcceptedGesture = 'closed_fist';
      this.lastAcceptedAt = nowTs;
      return buildSnap({
        gesture: wasPinching ? 'pinch_release' : 'closed_fist',
        acceptedGesture: 'closed_fist',
        acceptedAt: nowTs,
        trackingActive: true,
        hands: trackedHands,
        handCount: 1,
        pinchRatio: pose0.pinchRatio,
        confidence: primary.score,
        statusMessage: this.transformLocked ? 'Transform Locked' : 'Closed fist — manipulation frozen',
      });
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
          if (nowTs - this.lastPinchClickAt > this.calibration.gestureCooldownMs) {
            this.lastPinchClickAt = nowTs;
            this.lastAcceptedGesture = 'pinch';
            this.lastAcceptedAt = nowTs;
            return buildSnap({
              gesture: 'pinch',
              acceptedGesture: 'pinch',
              acceptedAt: nowTs,
              trackingActive: true,
              hands: trackedHands,
              handCount: 1,
              pinchRatio: pose0.pinchRatio,
              confidence: primary.score,
              statusMessage: 'Pinch select accepted',
            });
          }
          return buildSnap({
            gesture: 'point',
            ignoredReason: 'Pinch cooldown active',
            trackingActive: true,
            hands: trackedHands,
            handCount: 1,
            pinchRatio: pose0.pinchRatio,
            confidence: primary.score,
            statusMessage: 'Pinch held (cooldown)',
          });
        }
        return buildSnap({
          gesture: 'point',
          ignoredReason: 'Stabilizing pinch...',
          trackingActive: true,
          hands: trackedHands,
          handCount: 1,
          pinchRatio: pose0.pinchRatio,
          confidence: primary.score,
          statusMessage: 'Hold pinch briefly to select',
        });
      }

      // Already pinching: transition to pinch_drag once moved or held >= 6 frames
      const movedFromOrigin = Math.hypot(
        this.smoothCursorX - this.pinchOriginX,
        this.smoothCursorY - this.pinchOriginY
      );
      if (this.pinchHoldFrames >= 6 || movedFromOrigin > 0.025) {
        this.lastAcceptedGesture = 'pinch_drag';
        this.lastAcceptedAt = nowTs;
        return buildSnap({
          gesture: 'pinch_drag',
          acceptedGesture: 'pinch_drag',
          acceptedAt: nowTs,
          trackingActive: true,
          hands: trackedHands,
          handCount: 1,
          deltaX: deltaX * this.calibration.transformSensitivity,
          deltaY: deltaY * this.calibration.transformSensitivity,
          pinchRatio: pose0.pinchRatio,
          confidence: primary.score,
          statusMessage: this.transformLocked ? 'Transform Locked — drag blocked' : 'Pinch & drag — moving object',
        });
      }
    } else if (this.pinchActive) {
      // Explicit pinch release event completes drag cleanly
      this.pinchActive = false;
      this.pinchHoldFrames = 0;
      return buildSnap({
        gesture: 'pinch_release',
        trackingActive: true,
        hands: trackedHands,
        handCount: 1,
        pinchRatio: pose0.pinchRatio,
        confidence: primary.score,
        statusMessage: 'Pinch released',
      });
    } else {
      this.pinchHoldFrames = 0;
    }

    // 9. Two-Finger Scroll (index + middle extended, ring + pinky folded)
    const isTwoFingerScroll =
      pose0.indexExtended && pose0.middleExtended && !pose0.ringExtended && !pose0.pinkyExtended;

    if (isTwoFingerScroll) {
      this.swipeHistory = [];
      const curY = (primary.viewportLandmarks[8].y + primary.viewportLandmarks[12].y) / 2;
      const scrollDeltaY =
        this.prevScrollY !== null ? (curY - this.prevScrollY) * 650 * this.calibration.scrollSensitivity : 0;
      this.prevScrollY = curY;
      this.lastAcceptedGesture = 'two_finger_scroll';
      this.lastAcceptedAt = nowTs;
      return buildSnap({
        gesture: 'two_finger_scroll',
        acceptedGesture: 'two_finger_scroll',
        acceptedAt: nowTs,
        trackingActive: true,
        hands: trackedHands,
        handCount: 1,
        deltaX,
        deltaY,
        scrollDeltaY,
        pinchRatio: pose0.pinchRatio,
        confidence: primary.score,
        statusMessage: 'Two-finger scroll active',
      });
    }
    this.prevScrollY = null;

    // 4 & 8. Open Palm + Horizontal Swipe Detection
    const isOpenPalm =
      pose0.indexExtended && pose0.middleExtended && pose0.ringExtended && pose0.pinkyExtended;

    if (isOpenPalm) {
      const palmX = primary.viewportLandmarks[9].x;
      this.swipeHistory.push({ x: palmX, t: nowTs });
      this.swipeHistory = this.swipeHistory.filter((s) => nowTs - s.t <= 360);

      if (this.swipeHistory.length >= 4 && nowTs - this.lastSwipeAt > Math.max(600, this.calibration.gestureCooldownMs + 250)) {
        const oldest = this.swipeHistory[0];
        const dxSwipe = palmX - oldest.x;
        const dtSwipe = Math.max(1, nowTs - oldest.t);
        const swipeThreshold = 0.22 / Math.max(0.75, this.calibration.pointerSensitivity);

        if (Math.abs(dxSwipe) > swipeThreshold && dtSwipe <= 360) {
          this.lastSwipeAt = nowTs;
          this.swipeHistory = [];
          const swipeKind: ArGestureKind = dxSwipe > 0 ? 'swipe_right' : 'swipe_left';
          this.lastAcceptedGesture = swipeKind;
          this.lastAcceptedAt = nowTs;
          return buildSnap({
            gesture: swipeKind,
            acceptedGesture: swipeKind,
            acceptedAt: nowTs,
            trackingActive: true,
            hands: trackedHands,
            handCount: 1,
            deltaX: dxSwipe,
            pinchRatio: pose0.pinchRatio,
            confidence: primary.score,
            statusMessage: swipeKind === 'swipe_right' ? 'Swipe right recognized' : 'Swipe left recognized',
          });
        }
      }

      return buildSnap({
        gesture: 'open_palm',
        trackingActive: true,
        hands: trackedHands,
        handCount: 1,
        deltaX,
        deltaY,
        pinchRatio: pose0.pinchRatio,
        confidence: primary.score,
        statusMessage: 'Open palm — hand interaction mode active',
      });
    }

    this.swipeHistory = [];

    // 1. Index Finger Pointing (AR cursor)
    if (pose0.indexExtended && !pose0.middleExtended && !pose0.ringExtended && !pose0.pinkyExtended) {
      return buildSnap({
        gesture: 'point',
        trackingActive: true,
        hands: trackedHands,
        handCount: 1,
        deltaX,
        deltaY,
        pinchRatio: pose0.pinchRatio,
        confidence: primary.score,
        statusMessage: 'Pointing — AR cursor tracking index fingertip',
      });
    }

    return buildSnap({
      gesture: 'point',
      ignoredReason: 'Neutral hand pose',
      trackingActive: true,
      hands: trackedHands,
      handCount: 1,
      deltaX,
      deltaY,
      pinchRatio: pose0.pinchRatio,
      confidence: primary.score,
      statusMessage: 'Hand detected — point, pinch, open palm, or close fists to lock',
    });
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

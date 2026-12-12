/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra AR World — Real MediaPipe Hand Landmarker, Centralized 10+ Gesture Engine,
 * and Explicit Two-Hand Transform Lock State Machine.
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
  landmarks: HandLandmarkPoint[];
  viewportLandmarks: Array<{ x: number; y: number }>;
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
  | 'paused'
  | 'transform_lock'
  | 'transform_unlock';

export type TransformLockState =
  | 'idle'
  | 'one_hand_manipulation'
  | 'two_hand_manipulation'
  | 'lock_detection_pending'
  | 'locked'
  | 'unlock_detection_pending'
  | 'tracking_lost';

export interface GestureCalibrationSettings {
  pointerSensitivity: number; // 0.5 .. 1.8 (default 1.0)
  pinchThreshold: number; // 0.24 .. 0.48 (default 0.34)
  gestureSmoothing: number; // 0.15 .. 0.75 (default 0.4)
  scrollSensitivity: number; // 0.5 .. 2.0 (default 1.0)
  transformSensitivity: number; // 0.5 .. 1.8 (default 1.0)
  gestureCooldownMs: number; // 250 .. 900 (default 480)
}

export const DEFAULT_GESTURE_CALIBRATION: GestureCalibrationSettings = {
  pointerSensitivity: 1.0,
  pinchThreshold: 0.34,
  gestureSmoothing: 0.4,
  scrollSensitivity: 1.0,
  transformSensitivity: 1.0,
  gestureCooldownMs: 480,
};

export interface ArGestureSnapshot {
  gesture: ArGestureKind;
  acceptedGesture: ArGestureKind | null;
  acceptedAt: number;
  ignoredReason: string | null;
  trackingActive: boolean;
  paused: boolean;
  transformState: TransformLockState;
  transformLocked: boolean;
  lockProgress: number; // 0..1 while lock_detection_pending or unlock_detection_pending
  hands: TrackedHandData[];
  handCount: 0 | 1 | 2;
  cursorX: number;
  cursorY: number;
  deltaX: number;
  deltaY: number;
  scaleDelta: number;
  rotateDelta: number;
  scrollDeltaY: number;
  pinchRatio: number;
  confidence: number;
  statusMessage: string;
  timestamp: number;
}

export const HAND_CONNECTIONS: ReadonlyArray<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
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
 * Maps normalized video landmark (0..1, 0..1) into normalized viewport coordinates (0..1, 0..1)
 * matching CSS `object-fit: cover` and optional horizontal mirror (selfie camera).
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
    const renderedWidth = viewportHeight * videoAspect;
    const cropX = (renderedWidth - viewportWidth) / 2;
    sx = (vx * renderedWidth - cropX) / viewportWidth;
  } else {
    const renderedHeight = viewportWidth / videoAspect;
    const cropY = (renderedHeight - viewportHeight) / 2;
    sy = (vy * renderedHeight - cropY) / viewportHeight;
  }

  return {
    x: Math.max(0, Math.min(1, sx)),
    y: Math.max(0, Math.min(1, sy)),
  };
}

export interface FingerStates {
  thumbExtended: boolean;
  indexExtended: boolean;
  middleExtended: boolean;
  ringExtended: boolean;
  pinkyExtended: boolean;
  palmSize: number;
  pinchRatio: number;
  isPinching: boolean;
  isClosedFist: boolean;
  isOpenPalm: boolean;
}

/**
 * Scale-invariant 5-finger extension, closed-fist, open-palm, and pinch evaluator.
 */
export function analyzeHandPose(
  landmarks: HandLandmarkPoint[],
  pinchThreshold = DEFAULT_GESTURE_CALIBRATION.pinchThreshold
): FingerStates {
  const wrist = landmarks[0];
  const palmSize = Math.max(0.04, dist2D(wrist, landmarks[9]));

  const isFingerExtended = (tipIdx: number, pipIdx: number, mcpIdx: number) => {
    const tipDist = dist2D(wrist, landmarks[tipIdx]);
    const pipDist = dist2D(wrist, landmarks[pipIdx]);
    const mcpDist = dist2D(wrist, landmarks[mcpIdx]);
    return tipDist > pipDist * 1.08 && tipDist > mcpDist * 1.18;
  };

  const thumbTipSpread = dist2D(landmarks[4], landmarks[17]);
  const thumbIpSpread = dist2D(landmarks[3], landmarks[17]);
  const thumbExtended =
    thumbTipSpread > thumbIpSpread * 1.06 && dist2D(landmarks[4], landmarks[5]) > palmSize * 0.42;

  const indexExtended = isFingerExtended(8, 6, 5);
  const middleExtended = isFingerExtended(12, 10, 9);
  const ringExtended = isFingerExtended(16, 14, 13);
  const pinkyExtended = isFingerExtended(20, 18, 17);

  const pinchDist = dist2D(landmarks[4], landmarks[8]);
  const pinchRatio = pinchDist / palmSize;
  const clampedPinch = Math.max(0.22, Math.min(0.48, pinchThreshold));
  const isPinching = pinchRatio < clampedPinch;

  const isClosedFist =
    !indexExtended &&
    !middleExtended &&
    !ringExtended &&
    !pinkyExtended &&
    !isPinching;

  const isOpenPalm =
    indexExtended &&
    middleExtended &&
    ringExtended &&
    pinkyExtended &&
    !isPinching;

  return {
    thumbExtended,
    indexExtended,
    middleExtended,
    ringExtended,
    pinkyExtended,
    palmSize,
    pinchRatio,
    isPinching,
    isClosedFist,
    isOpenPalm,
  };
}

const LOCK_HOLD_FRAMES = 6;
const UNLOCK_HOLD_FRAMES = 9;

/**
 * Centralized deterministic 10+ gesture recognizer + explicit Two-Hand Transform Lock State Machine.
 */
export class ArLandmarkGestureClassifier {
  private calibration: GestureCalibrationSettings = { ...DEFAULT_GESTURE_CALIBRATION };
  private paused = false;

  // Explicit Transform Lock state machine
  private transformLocked = false;
  private lockHoldFrames = 0;
  private unlockHoldFrames = 0;
  private lastLockToggleAt = 0;

  // Smoothed landmarks per hand slot (0 and 1)
  private smoothedHands: Array<HandLandmarkPoint[] | null> = [null, null];

  // Cursor & motion state
  private smoothCursorX = 0.5;
  private smoothCursorY = 0.5;
  private prevCursorX = 0.5;
  private prevCursorY = 0.5;

  // Pinch state machine
  private pinchHoldFrames = 0;
  private pinchActive = false;
  private pinchOriginX = 0.5;
  private pinchOriginY = 0.5;
  private lastPinchClickAt = 0;

  // Pause gesture hold (3-finger hold)
  private pauseHoldFrames = 0;
  private lastPauseToggleAt = 0;

  // Two-hand transform tracking (reset whenever handCount !== 2 or locked)
  private prevTwoHandDist: number | null = null;
  private prevTwoHandAngle: number | null = null;
  private prevTwoHandMidX: number | null = null;
  private prevTwoHandMidY: number | null = null;

  // Two-finger scroll tracking
  private prevScrollY: number | null = null;

  // Horizontal swipe history
  private swipeHistory: Array<{ x: number; t: number }> = [];
  private lastSwipeAt = 0;

  // Tracking loss & accepted visual feedback
  private lostFrames = 0;
  private lastAcceptedGesture: ArGestureKind | null = null;
  private lastAcceptedAt = 0;

  constructor(options?: Partial<GestureCalibrationSettings> & { sensitivity?: number }) {
    if (options) {
      this.setCalibration({
        ...options,
        pointerSensitivity: options.pointerSensitivity ?? options.sensitivity ?? 1.0,
      });
    }
  }

  setSensitivity(val: number) {
    this.calibration.pointerSensitivity = Math.max(0.5, Math.min(1.8, val));
  }

  setCalibration(next: Partial<GestureCalibrationSettings>) {
    this.calibration = {
      pointerSensitivity: Math.max(0.5, Math.min(1.8, next.pointerSensitivity ?? this.calibration.pointerSensitivity)),
      pinchThreshold: Math.max(0.24, Math.min(0.48, next.pinchThreshold ?? this.calibration.pinchThreshold)),
      gestureSmoothing: Math.max(0.15, Math.min(0.75, next.gestureSmoothing ?? this.calibration.gestureSmoothing)),
      scrollSensitivity: Math.max(0.5, Math.min(2.0, next.scrollSensitivity ?? this.calibration.scrollSensitivity)),
      transformSensitivity: Math.max(0.5, Math.min(1.8, next.transformSensitivity ?? this.calibration.transformSensitivity)),
      gestureCooldownMs: Math.max(250, Math.min(900, next.gestureCooldownMs ?? this.calibration.gestureCooldownMs)),
    };
  }

  getCalibration(): GestureCalibrationSettings {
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

  /**
   * Explicit UI/control unlock or lock (never triggered passively by hands reappearing).
   */
  setTransformLocked(locked: boolean, nowTs = Date.now()) {
    this.transformLocked = locked;
    this.lockHoldFrames = 0;
    this.unlockHoldFrames = 0;
    this.lastLockToggleAt = nowTs;
    this.clearTwoHandHistory();
  }

  private clearTwoHandHistory() {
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
    this.lockHoldFrames = 0;
    this.unlockHoldFrames = 0;
    this.clearTwoHandHistory();
    this.prevScrollY = null;
    this.swipeHistory = [];
    this.lostFrames = 0;
  }

  private smoothLandmarkSet(slot: number, raw: HandLandmarkPoint[]): HandLandmarkPoint[] {
    const prev = this.smoothedHands[slot];
    const alpha = Math.max(0.22, Math.min(0.75, this.calibration.gestureSmoothing));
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

    // Tracking lost path — NEVER auto-unlock transformLocked!
    if (!rawHands || rawHands.length === 0) {
      this.lostFrames += 1;
      const wasPinching = this.pinchActive;
      this.pinchActive = false;
      this.pinchHoldFrames = 0;
      this.pauseHoldFrames = 0;
      this.lockHoldFrames = 0;
      this.unlockHoldFrames = 0;
      this.clearTwoHandHistory();
      this.prevScrollY = null;
      this.swipeHistory = [];
      if (this.lostFrames > 8) {
        this.smoothedHands = [null, null];
      }

      const transformState: TransformLockState = this.transformLocked
        ? 'locked'
        : this.lostFrames > 6
        ? 'tracking_lost'
        : 'idle';

      return {
        gesture: wasPinching ? 'pinch_release' : this.paused ? 'paused' : 'none',
        acceptedGesture: this.lastAcceptedGesture,
        acceptedAt: this.lastAcceptedAt,
        ignoredReason: null,
        trackingActive: false,
        paused: this.paused,
        transformState,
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
        statusMessage: this.transformLocked
          ? 'Transform Locked — hands outside frame will not alter object.'
          : this.lostFrames > 15
          ? 'Tracking lost — hold your hand clearly in front of the camera.'
          : 'Show your hand to the camera.',
        timestamp: nowTs,
      };
    }

    this.lostFrames = 0;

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
    const pose0 = analyzeHandPose(primary.landmarks, this.calibration.pinchThreshold);

    const anchor = pose0.indexExtended || pose0.isPinching ? primary.viewportLandmarks[8] : primary.viewportLandmarks[9];
    const cursorAlpha = Math.max(0.24, Math.min(0.68, this.calibration.gestureSmoothing * this.calibration.pointerSensitivity));
    this.prevCursorX = this.smoothCursorX;
    this.prevCursorY = this.smoothCursorY;
    this.smoothCursorX += (anchor.x - this.smoothCursorX) * cursorAlpha;
    this.smoothCursorY += (anchor.y - this.smoothCursorY) * cursorAlpha;
    const rawDeltaX = this.smoothCursorX - this.prevCursorX;
    const rawDeltaY = this.smoothCursorY - this.prevCursorY;

    // 1. Designated 3-finger Pause Toggle (works even while paused)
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
          transformState: this.transformLocked ? 'locked' : 'idle',
          transformLocked: this.transformLocked,
          lockProgress: 0,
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
        transformState: this.transformLocked ? 'locked' : 'idle',
        transformLocked: this.transformLocked,
        lockProgress: 0,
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

    // 2. Two-Hand Evaluation + Transform Lock / Unlock State Machine
    if (trackedHands.length === 2) {
      this.pinchActive = false;
      this.pinchHoldFrames = 0;
      this.prevScrollY = null;
      this.swipeHistory = [];

      const handA = trackedHands[0];
      const handB = trackedHands[1];
      const poseB = analyzeHandPose(handB.landmarks, this.calibration.pinchThreshold);
      const twoHandConfidence = (handA.score + handB.score) / 2;

      const pA = handA.viewportLandmarks[9];
      const pB = handB.viewportLandmarks[9];
      const midX = (pA.x + pB.x) / 2;
      const midY = (pA.y + pB.y) / 2;

      // Check BOTH closed fists -> LOCK gesture (must not emit scale/rotate/move!)
      const bothClosedFists = pose0.isClosedFist && poseB.isClosedFist && twoHandConfidence >= 0.45;
      // Check BOTH open palms -> explicit UNLOCK gesture when locked
      const bothOpenPalms = pose0.isOpenPalm && poseB.isOpenPalm && twoHandConfidence >= 0.45;

      if (!this.transformLocked && bothClosedFists) {
        // Immediately stop any active two-hand transform updates so fist closing cannot nudge object
        this.clearTwoHandHistory();
        this.unlockHoldFrames = 0;
        this.lockHoldFrames += 1;

        if (this.lockHoldFrames >= LOCK_HOLD_FRAMES && nowTs - this.lastLockToggleAt > 1000) {
          this.transformLocked = true;
          this.lockHoldFrames = 0;
          this.lastLockToggleAt = nowTs;
          this.lastAcceptedGesture = 'transform_lock';
          this.lastAcceptedAt = nowTs;
          return {
            gesture: 'transform_lock',
            acceptedGesture: 'transform_lock',
            acceptedAt: nowTs,
            ignoredReason: null,
            trackingActive: true,
            paused: false,
            transformState: 'locked',
            transformLocked: true,
            lockProgress: 1,
            hands: trackedHands,
            handCount: 2,
            cursorX: midX,
            cursorY: midY,
            deltaX: 0,
            deltaY: 0,
            scaleDelta: 1,
            rotateDelta: 0,
            scrollDeltaY: 0,
            pinchRatio: (pose0.pinchRatio + poseB.pinchRatio) / 2,
            confidence: twoHandConfidence,
            statusMessage: 'Transform Locked — safe to move hands away.',
            timestamp: nowTs,
          };
        }

        return {
          gesture: 'closed_fist',
          acceptedGesture: this.lastAcceptedGesture,
          acceptedAt: this.lastAcceptedAt,
          ignoredReason: 'Hold both fists steady to lock transform',
          trackingActive: true,
          paused: false,
          transformState: 'lock_detection_pending',
          transformLocked: false,
          lockProgress: Math.min(1, this.lockHoldFrames / LOCK_HOLD_FRAMES),
          hands: trackedHands,
          handCount: 2,
          cursorX: midX,
          cursorY: midY,
          deltaX: 0,
          deltaY: 0,
          scaleDelta: 1,
          rotateDelta: 0,
          scrollDeltaY: 0,
          pinchRatio: (pose0.pinchRatio + poseB.pinchRatio) / 2,
          confidence: twoHandConfidence,
          statusMessage: 'Locking transform… keep both fists closed.',
          timestamp: nowTs,
        };
      }

      // While LOCKED, handle explicit Two-Open-Palms Unlock, otherwise block ALL two-hand transforms!
      if (this.transformLocked) {
        this.clearTwoHandHistory();
        this.lockHoldFrames = 0;

        if (bothOpenPalms) {
          this.unlockHoldFrames += 1;
          if (this.unlockHoldFrames >= UNLOCK_HOLD_FRAMES && nowTs - this.lastLockToggleAt > 1000) {
            this.transformLocked = false;
            this.unlockHoldFrames = 0;
            this.lastLockToggleAt = nowTs;
            this.lastAcceptedGesture = 'transform_unlock';
            this.lastAcceptedAt = nowTs;
            return {
              gesture: 'transform_unlock',
              acceptedGesture: 'transform_unlock',
              acceptedAt: nowTs,
              ignoredReason: null,
              trackingActive: true,
              paused: false,
              transformState: 'idle',
              transformLocked: false,
              lockProgress: 0,
              hands: trackedHands,
              handCount: 2,
              cursorX: midX,
              cursorY: midY,
              deltaX: 0,
              deltaY: 0,
              scaleDelta: 1,
              rotateDelta: 0,
              scrollDeltaY: 0,
              pinchRatio: (pose0.pinchRatio + poseB.pinchRatio) / 2,
              confidence: twoHandConfidence,
              statusMessage: 'Transform Unlocked — two-hand manipulation active.',
              timestamp: nowTs,
            };
          }

          return {
            gesture: 'open_palm',
            acceptedGesture: this.lastAcceptedGesture,
            acceptedAt: this.lastAcceptedAt,
            ignoredReason: 'Hold both open palms to unlock transform',
            trackingActive: true,
            paused: false,
            transformState: 'unlock_detection_pending',
            transformLocked: true,
            lockProgress: Math.min(1, this.unlockHoldFrames / UNLOCK_HOLD_FRAMES),
            hands: trackedHands,
            handCount: 2,
            cursorX: midX,
            cursorY: midY,
            deltaX: 0,
            deltaY: 0,
            scaleDelta: 1,
            rotateDelta: 0,
            scrollDeltaY: 0,
            pinchRatio: (pose0.pinchRatio + poseB.pinchRatio) / 2,
            confidence: twoHandConfidence,
            statusMessage: 'Unlocking… hold both palms open.',
            timestamp: nowTs,
          };
        }

        this.unlockHoldFrames = 0;
        return {
          gesture: 'none',
          acceptedGesture: this.lastAcceptedGesture,
          acceptedAt: this.lastAcceptedAt,
          ignoredReason: 'Transform is locked',
          trackingActive: true,
          paused: false,
          transformState: 'locked',
          transformLocked: true,
          lockProgress: 1,
          hands: trackedHands,
          handCount: 2,
          cursorX: midX,
          cursorY: midY,
          deltaX: 0,
          deltaY: 0,
          scaleDelta: 1,
          rotateDelta: 0,
          scrollDeltaY: 0,
          pinchRatio: (pose0.pinchRatio + poseB.pinchRatio) / 2,
          confidence: twoHandConfidence,
          statusMessage: 'Transform Locked — hold both open palms or tap Unlock.',
          timestamp: nowTs,
        };
      }

      // Unlocked Two-Hand Scale / Rotate / Translate (guarded so single-hand fist closing does not jerk)
      this.lockHoldFrames = 0;
      this.unlockHoldFrames = 0;

      // If either hand just curled into a fist, freeze baseline rather than applying sudden shrink
      if (pose0.isClosedFist || poseB.isClosedFist) {
        this.clearTwoHandHistory();
        return {
          gesture: 'closed_fist',
          acceptedGesture: this.lastAcceptedGesture,
          acceptedAt: this.lastAcceptedAt,
          ignoredReason: 'Fist detected — stabilizing two-hand transform',
          trackingActive: true,
          paused: false,
          transformState: 'idle',
          transformLocked: false,
          lockProgress: 0,
          hands: trackedHands,
          handCount: 2,
          cursorX: midX,
          cursorY: midY,
          deltaX: 0,
          deltaY: 0,
          scaleDelta: 1,
          rotateDelta: 0,
          scrollDeltaY: 0,
          pinchRatio: (pose0.pinchRatio + poseB.pinchRatio) / 2,
          confidence: twoHandConfidence,
          statusMessage: 'Close both fists to lock exact transform.',
          timestamp: nowTs,
        };
      }

      const curDist = Math.max(0.05, dist2D(pA, pB));
      const curAngle = Math.atan2(pB.y - pA.y, pB.x - pA.x);

      let gesture: ArGestureKind = 'open_palm';
      let scaleDelta = 1;
      let rotateDelta = 0;
      let moveDx = 0;
      let moveDy = 0;
      let statusMessage = 'Two hands detected — spread to scale, twist to rotate, close both fists to lock.';

      if (this.prevTwoHandDist !== null && this.prevTwoHandAngle !== null) {
        const rawScale = curDist / this.prevTwoHandDist;
        let rawAngleDelta = curAngle - this.prevTwoHandAngle;
        if (rawAngleDelta > Math.PI) rawAngleDelta -= Math.PI * 2;
        if (rawAngleDelta < -Math.PI) rawAngleDelta += Math.PI * 2;

        const sens = this.calibration.transformSensitivity;
        moveDx = (this.prevTwoHandMidX !== null ? midX - this.prevTwoHandMidX : 0) * sens;
        moveDy = (this.prevTwoHandMidY !== null ? midY - this.prevTwoHandMidY : 0) * sens;

        const scaleChange = Math.abs(rawScale - 1);
        const angleChange = Math.abs(rawAngleDelta);

        if (scaleChange > 0.015) {
          gesture = 'two_hand_scale';
          const scaled = 1 + (rawScale - 1) * sens;
          scaleDelta = Math.max(0.88, Math.min(1.14, scaled));
          this.lastAcceptedGesture = 'two_hand_scale';
          this.lastAcceptedAt = nowTs;
          statusMessage = scaleDelta > 1 ? 'Two-hand spread — scaling up' : 'Two-hand pinch — scaling down';
        } else if (angleChange > 0.02 || Math.hypot(moveDx, moveDy) > 0.008) {
          gesture = 'two_hand_rotate';
          rotateDelta = Math.max(-0.24, Math.min(0.24, rawAngleDelta * sens));
          this.lastAcceptedGesture = 'two_hand_rotate';
          this.lastAcceptedAt = nowTs;
          statusMessage = 'Two-hand transform — rotating & positioning';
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
        transformState: 'two_hand_manipulation',
        transformLocked: false,
        lockProgress: 0,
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
        confidence: twoHandConfidence,
        statusMessage,
        timestamp: nowTs,
      };
    }

    // Single hand present: clear two-hand history immediately to avoid jumps on return
    this.clearTwoHandHistory();
    this.lockHoldFrames = 0;
    this.unlockHoldFrames = 0;

    // 3. Single Closed Fist (freeze 1-hand manipulation)
    if (pose0.isClosedFist) {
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
        transformState: this.transformLocked ? 'locked' : 'idle',
        transformLocked: this.transformLocked,
        lockProgress: 0,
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
        statusMessage: this.transformLocked
          ? 'Transform Locked — interaction clicks still work; 3D transform frozen.'
          : 'Closed fist — manipulation frozen',
        timestamp: nowTs,
      };
    }

    // 4. Pinch (Click vs Drag with stability, release & cooldown)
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
            return {
              gesture: 'pinch',
              acceptedGesture: 'pinch',
              acceptedAt: nowTs,
              ignoredReason: null,
              trackingActive: true,
              paused: false,
              transformState: this.transformLocked ? 'locked' : 'one_hand_manipulation',
              transformLocked: this.transformLocked,
              lockProgress: 0,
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
              statusMessage: 'Pinch click accepted',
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
            transformState: this.transformLocked ? 'locked' : 'idle',
            transformLocked: this.transformLocked,
            lockProgress: 0,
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
          ignoredReason: 'Stabilizing pinch…',
          trackingActive: true,
          paused: false,
          transformState: this.transformLocked ? 'locked' : 'idle',
          transformLocked: this.transformLocked,
          lockProgress: 0,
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
          statusMessage: 'Hold pinch briefly to confirm…',
          timestamp: nowTs,
        };
      }

      // Active pinch -> pinch_drag once moved beyond jitter threshold
      const movedFromOrigin = Math.hypot(
        this.smoothCursorX - this.pinchOriginX,
        this.smoothCursorY - this.pinchOriginY
      );
      if (movedFromOrigin > 0.015) {
        this.lastAcceptedGesture = 'pinch_drag';
        this.lastAcceptedAt = nowTs;
        return {
          gesture: 'pinch_drag',
          acceptedGesture: 'pinch_drag',
          acceptedAt: nowTs,
          ignoredReason: null,
          trackingActive: true,
          paused: false,
          transformState: this.transformLocked ? 'locked' : 'one_hand_manipulation',
          transformLocked: this.transformLocked,
          lockProgress: 0,
          hands: trackedHands,
          handCount: 1,
          cursorX: this.smoothCursorX,
          cursorY: this.smoothCursorY,
          deltaX: this.transformLocked ? 0 : rawDeltaX * this.calibration.transformSensitivity,
          deltaY: this.transformLocked ? 0 : rawDeltaY * this.calibration.transformSensitivity,
          scaleDelta: 1,
          rotateDelta: 0,
          scrollDeltaY: 0,
          pinchRatio: pose0.pinchRatio,
          confidence: primary.score,
          statusMessage: this.transformLocked
            ? 'Transform Locked — drag disabled for locked object.'
            : 'Pinch & drag active',
          timestamp: nowTs,
        };
      }

      return {
        gesture: 'point',
        acceptedGesture: this.lastAcceptedGesture,
        acceptedAt: this.lastAcceptedAt,
        ignoredReason: 'Pinch held stationary (prevents repeated clicks)',
        trackingActive: true,
        paused: false,
        transformState: this.transformLocked ? 'locked' : 'one_hand_manipulation',
        transformLocked: this.transformLocked,
        lockProgress: 0,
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
        statusMessage: 'Holding pinch — move hand to drag, or release.',
        timestamp: nowTs,
      };
    }

    // Pinch Release event on transition out of pinch
    if (this.pinchActive) {
      this.pinchActive = false;
      this.pinchHoldFrames = 0;
      return {
        gesture: 'pinch_release',
        acceptedGesture: 'pinch_release',
        acceptedAt: nowTs,
        ignoredReason: null,
        trackingActive: true,
        paused: false,
        transformState: this.transformLocked ? 'locked' : 'idle',
        transformLocked: this.transformLocked,
        lockProgress: 0,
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
    }
    this.pinchHoldFrames = 0;

    // 5. Two-Finger Scroll (index + middle extended, ring & pinky curled)
    const isTwoFingerScrollPose =
      pose0.indexExtended &&
      pose0.middleExtended &&
      !pose0.ringExtended &&
      !pose0.pinkyExtended;

    if (isTwoFingerScrollPose) {
      this.swipeHistory = [];
      const curY = (primary.viewportLandmarks[8].y + primary.viewportLandmarks[12].y) / 2;
      const rawScrollDy = this.prevScrollY !== null ? (curY - this.prevScrollY) * this.calibration.scrollSensitivity : 0;
      this.prevScrollY = curY;

      if (Math.abs(rawScrollDy) > 0.004) {
        this.lastAcceptedGesture = 'two_finger_scroll';
        this.lastAcceptedAt = nowTs;
        return {
          gesture: 'two_finger_scroll',
          acceptedGesture: 'two_finger_scroll',
          acceptedAt: nowTs,
          ignoredReason: null,
          trackingActive: true,
          paused: false,
          transformState: this.transformLocked ? 'locked' : 'idle',
          transformLocked: this.transformLocked,
          lockProgress: 0,
          hands: trackedHands,
          handCount: 1,
          cursorX: this.smoothCursorX,
          cursorY: this.smoothCursorY,
          deltaX: 0,
          deltaY: 0,
          scaleDelta: 1,
          rotateDelta: 0,
          scrollDeltaY: rawScrollDy,
          pinchRatio: pose0.pinchRatio,
          confidence: primary.score,
          statusMessage: rawScrollDy > 0 ? 'Two-finger scroll down' : 'Two-finger scroll up',
          timestamp: nowTs,
        };
      }
      return {
        gesture: 'two_finger_scroll',
        acceptedGesture: this.lastAcceptedGesture,
        acceptedAt: this.lastAcceptedAt,
        ignoredReason: null,
        trackingActive: true,
        paused: false,
        transformState: this.transformLocked ? 'locked' : 'idle',
        transformLocked: this.transformLocked,
        lockProgress: 0,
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
        statusMessage: 'Two fingers ready — move up or down to scroll',
        timestamp: nowTs,
      };
    }
    this.prevScrollY = null;

    // 6. Open Palm + Horizontal Swipe Left/Right
    if (pose0.isOpenPalm) {
      const palmX = primary.viewportLandmarks[9].x;
      this.swipeHistory.push({ x: palmX, t: nowTs });
      this.swipeHistory = this.swipeHistory.filter((item) => nowTs - item.t <= 360);

      if (this.swipeHistory.length >= 4 && nowTs - this.lastSwipeAt > 780) {
        const oldest = this.swipeHistory[0];
        const dx = palmX - oldest.x;
        const dt = Math.max(40, nowTs - oldest.t);
        const velocity = Math.abs(dx) / (dt / 1000);
        if (Math.abs(dx) > 0.16 && velocity > 0.52) {
          const swipeGesture: ArGestureKind = dx < 0 ? 'swipe_left' : 'swipe_right';
          this.lastSwipeAt = nowTs;
          this.swipeHistory = [];
          this.lastAcceptedGesture = swipeGesture;
          this.lastAcceptedAt = nowTs;
          return {
            gesture: swipeGesture,
            acceptedGesture: swipeGesture,
            acceptedAt: nowTs,
            ignoredReason: null,
            trackingActive: true,
            paused: false,
            transformState: this.transformLocked ? 'locked' : 'idle',
            transformLocked: this.transformLocked,
            lockProgress: 0,
            hands: trackedHands,
            handCount: 1,
            cursorX: this.smoothCursorX,
            cursorY: this.smoothCursorY,
            deltaX: dx,
            deltaY: 0,
            scaleDelta: 1,
            rotateDelta: 0,
            scrollDeltaY: 0,
            pinchRatio: pose0.pinchRatio,
            confidence: primary.score,
            statusMessage: swipeGesture === 'swipe_left' ? 'Swipe left' : 'Swipe right',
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
        transformState: this.transformLocked ? 'locked' : 'idle',
        transformLocked: this.transformLocked,
        lockProgress: 0,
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
        statusMessage: 'Open palm — swipe left/right or move cursor',
        timestamp: nowTs,
      };
    }

    this.swipeHistory = [];

    // 7. Index Finger Pointing (navigation cursor)
    if (pose0.indexExtended && !pose0.middleExtended) {
      return {
        gesture: 'point',
        acceptedGesture: this.lastAcceptedGesture,
        acceptedAt: this.lastAcceptedAt,
        ignoredReason: null,
        trackingActive: true,
        paused: false,
        transformState: this.transformLocked ? 'locked' : 'idle',
        transformLocked: this.transformLocked,
        lockProgress: 0,
        hands: trackedHands,
        handCount: 1,
        cursorX: this.smoothCursorX,
        cursorY: this.smoothCursorY,
        deltaX: rawDeltaX,
        deltaY: rawDeltaY,
        scaleDelta: 1,
        rotateDelta: 0,
        scrollDeltaY: 0,
        pinchRatio: pose0.pinchRatio,
        confidence: primary.score,
        statusMessage: 'Pointing — pinch thumb & index to select',
        timestamp: nowTs,
      };
    }

    return {
      gesture: 'point',
      acceptedGesture: this.lastAcceptedGesture,
      acceptedAt: this.lastAcceptedAt,
      ignoredReason: null,
      trackingActive: true,
      paused: false,
      transformState: this.transformLocked ? 'locked' : 'idle',
      transformLocked: this.transformLocked,
      lockProgress: 0,
      hands: trackedHands,
      handCount: 1,
      cursorX: this.smoothCursorX,
      cursorY: this.smoothCursorY,
      deltaX: rawDeltaX,
      deltaY: rawDeltaY,
      scaleDelta: 1,
      rotateDelta: 0,
      scrollDeltaY: 0,
      pinchRatio: pose0.pinchRatio,
      confidence: primary.score,
      statusMessage: 'Hand tracked',
      timestamp: nowTs,
    };
  }
}

// ---------------------------------------------------------------------------
// MediaPipe HandLandmarker Singleton Loader
// ---------------------------------------------------------------------------

let sharedLandmarkerPromise: Promise<HandLandmarker> | null = null;
let sharedLandmarkerInstance: HandLandmarker | null = null;

const MEDIAPIPE_WASM_CANDIDATES = [
  '/node_modules/@mediapipe/tasks-vision/wasm',
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm',
];

const HAND_LANDMARKER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export async function getSharedHandLandmarker(): Promise<HandLandmarker> {
  if (sharedLandmarkerInstance) return sharedLandmarkerInstance;
  if (sharedLandmarkerPromise) return sharedLandmarkerPromise;

  sharedLandmarkerPromise = (async () => {
    let lastErr: unknown = null;
    for (const wasmBase of MEDIAPIPE_WASM_CANDIDATES) {
      try {
        const vision = await FilesetResolver.forVisionTasks(wasmBase);
        try {
          const gpu = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: HAND_LANDMARKER_MODEL_URL,
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            numHands: 2,
            minHandDetectionConfidence: 0.55,
            minHandPresenceConfidence: 0.55,
            minTrackingConfidence: 0.5,
          });
          sharedLandmarkerInstance = gpu;
          return gpu;
        } catch {
          const cpu = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: HAND_LANDMARKER_MODEL_URL,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numHands: 2,
            minHandDetectionConfidence: 0.52,
            minHandPresenceConfidence: 0.52,
            minTrackingConfidence: 0.48,
          });
          sharedLandmarkerInstance = cpu;
          return cpu;
        }
      } catch (err) {
        lastErr = err;
      }
    }
    sharedLandmarkerPromise = null;
    throw lastErr instanceof Error ? lastErr : new Error('Failed to load MediaPipe HandLandmarker.');
  })();

  return sharedLandmarkerPromise;
}

export function disposeSharedHandLandmarker() {
  try {
    sharedLandmarkerInstance?.close();
  } catch {}
  sharedLandmarkerInstance = null;
  sharedLandmarkerPromise = null;
}

export function stopMediaStreamSafely(stream: MediaStream | null | undefined) {
  if (!stream) return;
  try {
    for (const track of stream.getTracks()) {
      try {
        track.stop();
      } catch {}
    }
  } catch {}
}

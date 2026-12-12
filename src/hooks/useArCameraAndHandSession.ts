/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Shared AR Camera, MediaPipe HandLandmarker, and Hand Focus Background Segmentation Hook.
 * Zero feedback loops: `requestedFacing` is strictly separated from `actualFacing`.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { ImageSegmenter } from '@mediapipe/tasks-vision';
import {
  ArLandmarkGestureClassifier,
  DEFAULT_GESTURE_CALIBRATION,
  INITIAL_GESTURE_SNAPSHOT,
  getSharedHandLandmarker,
  stopMediaStreamSafely,
  type ArGestureSnapshot,
  type ArSessionPhase,
  type GestureCalibrationSettings,
  type HandLandmarkPoint,
} from '../lib/arHandTrackingEngine';
import {
  ArHandFocusCompositor,
  DEFAULT_AR_BACKGROUND_CONFIG,
  getSharedImageSegmenter,
  resolveBackgroundPipelineMode,
  type ArBackgroundConfig,
} from '../lib/arBackgroundSegmentation';

export interface UseArCameraAndHandSessionOptions {
  enabled?: boolean;
  gesturesEnabled?: boolean;
  gesturesPaused?: boolean;
  sensitivity?: number;
  initialFacing?: 'user' | 'environment';
  initialCalibration?: GestureCalibrationSettings;
  initialBackground?: ArBackgroundConfig;
  onFrame?: (snapshot: ArGestureSnapshot) => void;
  onGestureFrame?: (snapshot: ArGestureSnapshot) => void;
}

export interface UseArCameraAndHandSessionReturn {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  bgCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  containerRef: React.MutableRefObject<HTMLDivElement | null>;
  snapshotRef: React.MutableRefObject<ArGestureSnapshot>;
  phase: ArSessionPhase;
  statusMessage: string;
  statusLabel: string;
  errorDetail: string | null;
  errorMessage: string | null;
  isCameraLive: boolean;
  videoDimensions: { width: number; height: number };
  hudSnapshot: ArGestureSnapshot;
  requestedFacing: 'user' | 'environment';
  actualFacing: 'user' | 'environment';
  mirrorX: boolean;
  calibration: GestureCalibrationSettings;
  setCalibration: (patch: Partial<GestureCalibrationSettings>) => void;
  resetCalibration: () => void;
  paused: boolean;
  setPaused: (paused: boolean) => void;
  transformLocked: boolean;
  setTransformLocked: (locked: boolean) => void;
  backgroundConfig: ArBackgroundConfig;
  setBackgroundConfig: React.Dispatch<React.SetStateAction<ArBackgroundConfig>>;
  segmenterMode: 'passthrough' | 'segmenter_hand_focus' | 'landmark_mask_fallback';
  switchCamera: () => void;
  retryCamera: () => void;
  stopSession: () => void;
}

export function useArCameraAndHandSession(
  options: UseArCameraAndHandSessionOptions = {}
): UseArCameraAndHandSessionReturn {
  const {
    enabled = true,
    gesturesEnabled = true,
    gesturesPaused = false,
    sensitivity,
    initialFacing = 'user',
    initialCalibration = DEFAULT_GESTURE_CALIBRATION,
    initialBackground = DEFAULT_AR_BACKGROUND_CONFIG,
    onFrame,
    onGestureFrame,
  } = options;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const classifierRef = useRef<ArLandmarkGestureClassifier>(
    new ArLandmarkGestureClassifier(
      typeof sensitivity === 'number'
        ? { ...initialCalibration, pointerSensitivity: sensitivity, transformSensitivity: sensitivity }
        : initialCalibration
    )
  );
  const compositorRef = useRef<ArHandFocusCompositor>(new ArHandFocusCompositor());
  const segmenterRef = useRef<ImageSegmenter | null>(null);
  const snapshotRef = useRef<ArGestureSnapshot>({ ...INITIAL_GESTURE_SNAPSHOT });
  const onFrameRef = useRef(onFrame || onGestureFrame);
  onFrameRef.current = onFrame || onGestureFrame;

  const [requestedFacing, setRequestedFacing] = useState<'user' | 'environment'>(initialFacing);
  const [actualFacing, setActualFacing] = useState<'user' | 'environment'>(initialFacing);
  const [retryCounter, setRetryCounter] = useState(0);
  const [phase, setPhase] = useState<ArSessionPhase>(enabled ? 'camera_requesting' : 'idle');
  const [statusMessage, setStatusMessage] = useState<string>('Requesting camera access…');
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [videoDimensions, setVideoDimensions] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const [hudSnapshot, setHudSnapshot] = useState<ArGestureSnapshot>({ ...INITIAL_GESTURE_SNAPSHOT });
  const [calibration, setCalibrationState] = useState<GestureCalibrationSettings>(() =>
    typeof sensitivity === 'number'
      ? { ...initialCalibration, pointerSensitivity: sensitivity, transformSensitivity: sensitivity }
      : initialCalibration
  );
  const [paused, setPausedState] = useState<boolean>(gesturesPaused);
  const [transformLocked, setTransformLockedState] = useState<boolean>(false);
  const [backgroundConfig, setBackgroundConfig] = useState<ArBackgroundConfig>(initialBackground);
  const [segmenterReady, setSegmenterReady] = useState<boolean>(false);

  const bgConfigRef = useRef<ArBackgroundConfig>(backgroundConfig);
  bgConfigRef.current = backgroundConfig;
  const gesturesEnabledRef = useRef<boolean>(gesturesEnabled);
  gesturesEnabledRef.current = gesturesEnabled;

  const mirrorX = actualFacing === 'user';

  const setCalibration = useCallback((patch: Partial<GestureCalibrationSettings>) => {
    setCalibrationState((prev) => {
      const merged = { ...prev, ...patch };
      classifierRef.current.setCalibration(merged);
      return merged;
    });
  }, []);

  const resetCalibration = useCallback(() => {
    classifierRef.current.setCalibration(DEFAULT_GESTURE_CALIBRATION);
    setCalibrationState({ ...DEFAULT_GESTURE_CALIBRATION });
  }, []);

  const setPaused = useCallback((next: boolean) => {
    classifierRef.current.setPaused(next);
    setPausedState(next);
  }, []);

  useEffect(() => {
    classifierRef.current.setPaused(gesturesPaused);
    setPausedState(gesturesPaused);
  }, [gesturesPaused]);

  useEffect(() => {
    if (typeof sensitivity === 'number') {
      setCalibration({ pointerSensitivity: sensitivity, transformSensitivity: sensitivity });
    }
  }, [sensitivity, setCalibration]);

  const setTransformLocked = useCallback((locked: boolean) => {
    classifierRef.current.setTransformLocked(locked, performance.now());
    setTransformLockedState(locked);
  }, []);

  const stopSession = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    stopMediaStreamSafely(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) {
      try {
        videoRef.current.pause();
        videoRef.current.srcObject = null;
      } catch {}
    }
    classifierRef.current.reset();
    snapshotRef.current = { ...INITIAL_GESTURE_SNAPSHOT };
    setPhase('stopped');
  }, []);

  const switchCamera = useCallback(() => {
    setRequestedFacing((prev) => (prev === 'user' ? 'environment' : 'user'));
  }, []);

  const retryCamera = useCallback(() => {
    setErrorDetail(null);
    setRetryCounter((c) => c + 1);
  }, []);

  // Load MediaPipe ImageSegmenter lazily whenever background replacement or Hand Focus Mode is enabled
  useEffect(() => {
    const needsSeg = backgroundConfig.handFocusMode || backgroundConfig.preset !== 'original';
    if (!enabled || !needsSeg || segmenterRef.current) return;
    let cancelled = false;
    getSharedImageSegmenter()
      .then((seg) => {
        if (!cancelled) {
          segmenterRef.current = seg;
          setSegmenterReady(true);
        }
      })
      .catch(() => {
        if (!cancelled) setSegmenterReady(false);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, backgroundConfig.handFocusMode, backgroundConfig.preset]);

  // Main Camera + MediaPipe HandLandmarker lifecycle
  useEffect(() => {
    if (!enabled) {
      stopSession();
      setPhase('idle');
      return;
    }

    let disposed = false;
    let lastVideoTime = -1;
    let currentPhase: ArSessionPhase = 'camera_requesting';

    const setSafePhase = (nextPhase: ArSessionPhase, msg: string) => {
      if (disposed) return;
      currentPhase = nextPhase;
      setPhase(nextPhase);
      setStatusMessage(msg);
    };

    const waitForVideoReady = (video: HTMLVideoElement): Promise<void> =>
      new Promise((resolve, reject) => {
        if (video.readyState >= 2 && video.videoWidth > 0) {
          resolve();
          return;
        }
        let settled = false;
        const cleanup = () => {
          video.removeEventListener('loadedmetadata', check);
          video.removeEventListener('canplay', check);
          clearTimeout(timer);
        };
        const check = () => {
          if (settled) return;
          if (video.videoWidth > 0 && video.videoHeight > 0) {
            settled = true;
            cleanup();
            resolve();
          }
        };
        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          cleanup();
          if (video.videoWidth > 0) resolve();
          else reject(new Error('Camera stream started without video dimensions.'));
        }, 5500);
        video.addEventListener('loadedmetadata', check);
        video.addEventListener('canplay', check);
      });

    const start = async () => {
      try {
        setErrorDetail(null);
        setSafePhase('camera_requesting', 'Requesting camera permission…');

        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Camera API (getUserMedia) is unavailable in this browser or non-HTTPS context.');
        }

        let stream: MediaStream | null = null;
        let resolvedFacing: 'user' | 'environment' = requestedFacing;
        const preferredHeight = window.innerWidth < 640 ? 540 : 720;
        const preferredWidth = window.innerWidth < 640 ? 960 : 1280;

        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: requestedFacing },
              width: { ideal: preferredWidth },
              height: { ideal: preferredHeight },
            },
            audio: false,
          });
        } catch {
          // Graceful fallback to any available webcam
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          resolvedFacing = 'user';
        }

        if (disposed) {
          stopMediaStreamSafely(stream);
          return;
        }

        const videoTrack = stream.getVideoTracks()[0];
        const trackSettings = videoTrack?.getSettings?.();
        if (trackSettings?.facingMode === 'environment' || trackSettings?.facingMode === 'user') {
          resolvedFacing = trackSettings.facingMode;
        }

        streamRef.current = stream;
        setActualFacing(resolvedFacing);
        setSafePhase('camera_granted', 'Camera connected — initializing live video feed…');

        if (videoTrack) {
          videoTrack.onended = () => {
            if (!disposed) {
              setErrorDetail('Camera feed was interrupted by the system or another app.');
              setSafePhase('camera_error', 'Camera interrupted — tap Retry Camera.');
            }
          };
        }

        const videoEl = videoRef.current;
        if (!videoEl) {
          throw new Error('AR video surface failed to mount.');
        }

        videoEl.srcObject = stream;
        videoEl.muted = true;
        videoEl.playsInline = true;
        await waitForVideoReady(videoEl);
        await videoEl.play().catch(() => {});
        if (!disposed) {
          setVideoDimensions({ width: videoEl.videoWidth || 0, height: videoEl.videoHeight || 0 });
        }

        if (disposed) return;
        setSafePhase('model_loading', 'Camera active — loading MediaPipe Hand Tracking…');

        const landmarker = await getSharedHandLandmarker().catch((err) => {
          if (!disposed) {
            const msg = err instanceof Error ? err.message : 'MediaPipe model failed to load.';
            setErrorDetail(`Hand tracking unavailable (${msg}). Camera feed remains live.`);
            setSafePhase('tracking_error', 'Camera live — hand tracking model could not load.');
          }
          return null;
        });

        if (disposed) return;
        if (landmarker) {
          setSafePhase('tracking_ready', 'MediaPipe tracking ready — show your hand.');
        }

        const loop = () => {
          if (disposed) return;
          const v = videoRef.current;
          const container = containerRef.current;
          const nowTs = performance.now();

          if (v && v.readyState >= 2 && v.videoWidth > 0 && container) {
            const rect = container.getBoundingClientRect();
            const vw = Math.max(1, rect.width);
            const vh = Math.max(1, rect.height);
            const mirror = resolvedFacing === 'user';

            // Resize background segmentation canvas cleanly if active
            const bgCanvas = bgCanvasRef.current;
            const bgCfg = bgConfigRef.current;
            if (bgCanvas && (bgCfg.handFocusMode || bgCfg.preset !== 'original')) {
              const targetW = Math.max(1, Math.round(vw));
              const targetH = Math.max(1, Math.round(vh));
              if (bgCanvas.width !== targetW || bgCanvas.height !== targetH) {
                bgCanvas.width = targetW;
                bgCanvas.height = targetH;
              }
            }

            if (landmarker && gesturesEnabledRef.current && v.currentTime !== lastVideoTime) {
              lastVideoTime = v.currentTime;
              try {
                const res = landmarker.detectForVideo(v, nowTs);
                const rawHands: Array<{
                  handedness: 'Left' | 'Right';
                  score: number;
                  landmarks: HandLandmarkPoint[];
                }> = [];

                const lmLists = res?.landmarks ?? [];
                const handednessLists = res?.handedness ?? [];

                for (let i = 0; i < lmLists.length; i++) {
                  const pts = lmLists[i];
                  if (!pts || pts.length < 21) continue;
                  const cat = handednessLists[i]?.[0];
                  rawHands.push({
                    handedness: cat?.categoryName === 'Left' ? 'Left' : 'Right',
                    score: typeof cat?.score === 'number' ? cat.score : 0.9,
                    landmarks: pts.map((p) => ({ x: p.x, y: p.y, z: p.z })),
                  });
                }

                const snap = classifierRef.current.processHands({
                  rawHands,
                  videoWidth: v.videoWidth,
                  videoHeight: v.videoHeight,
                  viewportWidth: vw,
                  viewportHeight: vh,
                  mirrorX: mirror,
                  nowTs,
                });

                snapshotRef.current = snap;
                setHudSnapshot(snap);

                // Sync discrete state transitions into React state only when values actually change
                if (snap.paused !== paused) setPausedState(snap.paused);
                if (snap.transformLocked !== transformLocked) {
                  setTransformLockedState(snap.transformLocked);
                }

                if (snap.trackingActive && currentPhase !== 'hand_detected') {
                  setSafePhase('hand_detected', snap.statusMessage);
                } else if (!snap.trackingActive && currentPhase === 'hand_detected') {
                  setSafePhase('tracking_lost', snap.statusMessage);
                }

                // Render segmented background + Hand Focus Mode if enabled
                if (bgCanvas) {
                  compositorRef.current.renderFrame({
                    outputCanvas: bgCanvas,
                    video: v,
                    mirrorX: mirror,
                    hands: snap.hands,
                    config: bgCfg,
                    segmenter: segmenterRef.current,
                    nowTs,
                  });
                }

                onFrameRef.current?.(snap);
              } catch {
                // Single-frame inference skip
              }
            } else if (bgCanvas && (bgCfg.handFocusMode || bgCfg.preset !== 'original')) {
              compositorRef.current.renderFrame({
                outputCanvas: bgCanvas,
                video: v,
                mirrorX: mirror,
                hands: snapshotRef.current.hands,
                config: bgCfg,
                segmenter: segmenterRef.current,
                nowTs,
              });
            }
          }

          rafRef.current = requestAnimationFrame(loop);
        };

        rafRef.current = requestAnimationFrame(loop);
      } catch (err) {
        if (disposed) return;
        const msg = err instanceof Error ? err.message : 'Unable to access device camera.';
        setErrorDetail(msg);
        setSafePhase('camera_error', 'Camera permission required or unavailable.');
      }
    };

    start();

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && videoRef.current?.srcObject) {
        videoRef.current.play().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      stopMediaStreamSafely(streamRef.current);
      streamRef.current = null;
      if (videoRef.current) {
        try {
          videoRef.current.pause();
          videoRef.current.srcObject = null;
        } catch {}
      }
    };
  }, [enabled, requestedFacing, retryCounter]);

  const segmenterMode = resolveBackgroundPipelineMode(backgroundConfig, segmenterReady);
  const isCameraLive =
    phase === 'camera_granted' ||
    phase === 'video_ready' ||
    phase === 'model_loading' ||
    phase === 'tracking_ready' ||
    phase === 'hand_detected' ||
    phase === 'tracking_lost' ||
    phase === 'tracking_error';

  return {
    videoRef,
    bgCanvasRef,
    containerRef,
    snapshotRef,
    phase,
    statusMessage,
    statusLabel: statusMessage,
    errorDetail,
    errorMessage: errorDetail,
    isCameraLive,
    videoDimensions,
    hudSnapshot,
    requestedFacing,
    actualFacing,
    mirrorX,
    calibration,
    setCalibration,
    resetCalibration,
    paused,
    setPaused,
    transformLocked,
    setTransformLocked,
    backgroundConfig,
    setBackgroundConfig,
    segmenterMode,
    switchCamera,
    retryCamera,
    stopSession,
  };
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Shared AR Camera & MediaPipe Hand-Tracking Lifecycle Hook
 *
 * Fixes all previous AR camera failures:
 * 1. Keeps <video> always mounted so ref is never null when getUserMedia resolves.
 * 2. Separates requestedFacing from actualFacing so camera fallback never triggers
 *    a React useEffect cleanup loop that shuts down the newly granted stream.
 * 3. Waits for loadedmetadata + videoWidth > 0 + video.play() before starting MediaPipe.
 * 4. Separates explicit state phases (camera_requesting -> camera_granted -> video_ready ->
 *    model_loading -> tracking_ready -> hand_detected / tracking_lost / camera_error / tracking_error).
 * 5. Handles track interruption ('ended'), visibilitychange, retry, camera switching, and strict cleanup.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArLandmarkGestureClassifier,
  INITIAL_GESTURE_SNAPSHOT,
  loadSharedHandLandmarker,
  type ArGestureSnapshot,
  type ArSessionPhase,
} from '../lib/arHandTrackingEngine';
import type { ArGestureCalibration } from '../lib/arWorkspaceStore';
import { requestArCameraStream, stopMediaStreamSafely } from '../lib/arCapabilityAndGestureEngine';

export interface UseArCameraAndHandSessionOptions {
  enabled: boolean;
  gesturesEnabled: boolean;
  gesturesPaused: boolean;
  sensitivity: number;
  calibration?: Partial<ArGestureCalibration>;
  initialFacing?: 'user' | 'environment';
  onGestureFrame?: (snapshot: ArGestureSnapshot) => void;
}

export function useArCameraAndHandSession(options: UseArCameraAndHandSessionOptions) {
  const {
    enabled,
    gesturesEnabled,
    gesturesPaused,
    sensitivity,
    calibration,
    initialFacing = 'user',
    onGestureFrame,
  } = options;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const snapshotRef = useRef<ArGestureSnapshot>({ ...INITIAL_GESTURE_SNAPSHOT });
  const classifierRef = useRef<ArLandmarkGestureClassifier>(
    new ArLandmarkGestureClassifier({ sensitivity, calibration })
  );
  const onGestureFrameRef = useRef(onGestureFrame);
  const gesturesEnabledRef = useRef(gesturesEnabled);
  const gesturesPausedRef = useRef(gesturesPaused);

  const [requestedFacing, setRequestedFacing] = useState<'user' | 'environment'>(initialFacing);
  const [actualFacing, setActualFacing] = useState<'user' | 'environment'>(initialFacing);
  const [phase, setPhase] = useState<ArSessionPhase>(enabled ? 'camera_requesting' : 'idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [videoDimensions, setVideoDimensions] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const [hudSnapshot, setHudSnapshot] = useState<ArGestureSnapshot>(INITIAL_GESTURE_SNAPSHOT);
  const [retryNonce, setRetryNonce] = useState(0);

  useEffect(() => {
    onGestureFrameRef.current = onGestureFrame;
  }, [onGestureFrame]);

  useEffect(() => {
    gesturesEnabledRef.current = gesturesEnabled;
  }, [gesturesEnabled]);

  useEffect(() => {
    gesturesPausedRef.current = gesturesPaused;
    classifierRef.current.setPaused(gesturesPaused);
  }, [gesturesPaused]);

  useEffect(() => {
    classifierRef.current.setSensitivity(sensitivity);
    if (calibration) {
      classifierRef.current.setCalibration({
        pointerSensitivity: calibration.pointerSensitivity ?? sensitivity,
        ...calibration,
      });
    }
  }, [sensitivity, calibration]);

  const lockTransform = useCallback(() => {
    classifierRef.current.lockTransform();
    const nextSnap: ArGestureSnapshot = {
      ...snapshotRef.current,
      transformState: 'locked',
      transformLocked: true,
      lockProgress: 1,
      statusMessage: 'Transform Locked — release unlock gesture or tap Unlock',
    };
    snapshotRef.current = nextSnap;
    setHudSnapshot(nextSnap);
  }, []);

  const unlockTransform = useCallback(() => {
    classifierRef.current.unlockTransform();
    const nextSnap: ArGestureSnapshot = {
      ...snapshotRef.current,
      transformState: snapshotRef.current.trackingActive ? 'one_hand' : 'idle',
      transformLocked: false,
      lockProgress: 0,
      statusMessage: 'Transform Unlocked — ready',
    };
    snapshotRef.current = nextSnap;
    setHudSnapshot(nextSnap);
  }, []);

  const stopSession = useCallback(() => {
    stopMediaStreamSafely(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) {
      try {
        videoRef.current.pause();
      } catch {
        // Ignore
      }
      videoRef.current.srcObject = null;
    }
    classifierRef.current.reset();
    snapshotRef.current = { ...INITIAL_GESTURE_SNAPSHOT };
    setHudSnapshot({ ...INITIAL_GESTURE_SNAPSHOT });
    setVideoDimensions({ width: 0, height: 0 });
    setPhase('stopped');
  }, []);

  const switchCamera = useCallback(() => {
    setRequestedFacing((prev) => (prev === 'user' ? 'environment' : 'user'));
  }, []);

  const retryCamera = useCallback(() => {
    setErrorMessage(null);
    setRetryNonce((n) => n + 1);
  }, []);

  // Main Camera + MediaPipe HandLandmarker lifecycle
  useEffect(() => {
    if (!enabled) {
      stopMediaStreamSafely(streamRef.current);
      streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
      setPhase('idle');
      setErrorMessage(null);
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let lastVideoTime = -1;
    let lastHudUpdate = 0;
    let tabHidden = typeof document !== 'undefined' && document.hidden;

    const onVisibilityChange = () => {
      tabHidden = document.hidden;
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const runPipeline = async () => {
      setPhase('camera_requesting');
      setErrorMessage(null);

      // Stop any prior stream before opening a new one
      stopMediaStreamSafely(streamRef.current);
      streamRef.current = null;

      const camRes = await requestArCameraStream(requestedFacing === 'environment');
      if (cancelled) {
        stopMediaStreamSafely(camRes.stream);
        return;
      }

      if (!camRes.ok || !camRes.stream) {
        setPhase('camera_error');
        setErrorMessage(camRes.error || 'Camera could not be started.');
        return;
      }

      streamRef.current = camRes.stream;
      const resolvedFacing = camRes.facingMode || requestedFacing;
      setActualFacing(resolvedFacing);
      setPhase('camera_granted');

      // Watch for hardware interruption / camera unplug
      const primaryVideoTrack = camRes.stream.getVideoTracks()[0];
      const handleTrackEnded = () => {
        if (!cancelled) {
          setPhase('camera_error');
          setErrorMessage('Camera stream was interrupted. Click Retry Camera to reconnect.');
        }
      };
      primaryVideoTrack?.addEventListener('ended', handleTrackEnded);

      // Attach stream to ALWAYS-mounted <video> element and wait for real frame dimensions
      const videoEl = videoRef.current;
      if (!videoEl) {
        setPhase('camera_error');
        setErrorMessage('Video preview element was unavailable.');
        return;
      }

      videoEl.srcObject = camRes.stream;
      videoEl.muted = true;
      videoEl.playsInline = true;
      videoEl.setAttribute('playsinline', 'true');
      videoEl.setAttribute('webkit-playsinline', 'true');

      try {
        await new Promise<void>((resolve, reject) => {
          if (videoEl.readyState >= 1 && videoEl.videoWidth > 0) {
            resolve();
            return;
          }
          const timeoutId = window.setTimeout(() => {
            cleanupListeners();
            resolve();
          }, 3500);
          const onReady = () => {
            cleanupListeners();
            resolve();
          };
          const onErr = () => {
            cleanupListeners();
            reject(new Error('Video element failed to load camera stream metadata.'));
          };
          const cleanupListeners = () => {
            window.clearTimeout(timeoutId);
            videoEl.removeEventListener('loadedmetadata', onReady);
            videoEl.removeEventListener('canplay', onReady);
            videoEl.removeEventListener('error', onErr);
          };
          videoEl.addEventListener('loadedmetadata', onReady);
          videoEl.addEventListener('canplay', onReady);
          videoEl.addEventListener('error', onErr);
        });

        await videoEl.play();
      } catch (playErr: any) {
        if (cancelled) return;
        setPhase('camera_error');
        setErrorMessage(playErr?.message || 'Unable to start live camera video playback. Tap Retry Camera.');
        return;
      }

      if (cancelled) return;

      // Confirm valid video dimensions before initializing frame-based hand tracking
      const vw = videoEl.videoWidth || 640;
      const vh = videoEl.videoHeight || 480;
      setVideoDimensions({ width: vw, height: vh });
      setPhase('video_ready');

      // Load MediaPipe Hand Landmarker model
      setPhase('model_loading');
      let landmarker;
      try {
        landmarker = await loadSharedHandLandmarker();
      } catch (modelErr: any) {
        if (cancelled) return;
        setPhase('tracking_error');
        setErrorMessage(
          modelErr?.message ||
            'Live camera is active, but MediaPipe hand tracking could not load. Touch/mouse controls remain active.'
        );
        return;
      }

      if (cancelled) return;
      classifierRef.current.reset();
      setPhase('tracking_ready');

      // Continuous MediaPipe VIDEO inference loop (single loop, zero React re-render per frame)
      const detectLoop = (now: number) => {
        if (cancelled) return;

        const v = videoRef.current;
        if (
          !tabHidden &&
          gesturesEnabledRef.current &&
          v &&
          v.readyState >= 2 &&
          v.videoWidth > 0 &&
          v.videoHeight > 0 &&
          v.currentTime !== lastVideoTime
        ) {
          lastVideoTime = v.currentTime;
          try {
            const result = landmarker.detectForVideo(v, performance.now());
            const rawHands: Array<{
              handedness: 'Left' | 'Right';
              score: number;
              landmarks: Array<{ x: number; y: number; z: number }>;
            }> = [];

            if (result?.landmarks && result.landmarks.length > 0) {
              for (let i = 0; i < result.landmarks.length; i++) {
                const lms = result.landmarks[i];
                if (!lms || lms.length < 21) continue;
                const cat = result.handednesses?.[i]?.[0];
                const label = cat?.categoryName === 'Left' ? 'Left' : 'Right';
                const score = typeof cat?.score === 'number' ? cat.score : 0.85;
                rawHands.push({
                  handedness: label,
                  score,
                  landmarks: lms.map((p) => ({ x: p.x, y: p.y, z: p.z })),
                });
              }
            }

            const rect = containerRef.current?.getBoundingClientRect();
            const viewportW = rect?.width || window.innerWidth;
            const viewportH = rect?.height || window.innerHeight;

            const snap = classifierRef.current.processHands({
              rawHands,
              videoWidth: v.videoWidth,
              videoHeight: v.videoHeight,
              viewportWidth: viewportW,
              viewportHeight: viewportH,
              mirrorX: resolvedFacing === 'user',
              nowTs: now,
            });

            const prevGesture = snapshotRef.current.gesture;
            const prevActive = snapshotRef.current.trackingActive;
            const prevTransformState = snapshotRef.current.transformState;
            const prevLocked = snapshotRef.current.transformLocked;
            snapshotRef.current = snap;

            // Dispatch gesture actions immediately via ref callback
            onGestureFrameRef.current?.(snap);

            // Update lightweight HUD React state on transitions or ~7 Hz
            if (
              snap.gesture !== prevGesture ||
              snap.trackingActive !== prevActive ||
              snap.transformState !== prevTransformState ||
              snap.transformLocked !== prevLocked ||
              now - lastHudUpdate > 140
            ) {
              lastHudUpdate = now;
              setHudSnapshot(snap);
              setPhase(snap.trackingActive ? 'hand_detected' : prevActive ? 'tracking_lost' : 'tracking_ready');
            }
          } catch {
            // Skip single transient video decode frame
          }
        }

        rafId = requestAnimationFrame(detectLoop);
      };

      rafId = requestAnimationFrame(detectLoop);
    };

    runPipeline();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      stopMediaStreamSafely(streamRef.current);
      streamRef.current = null;
      if (videoRef.current) {
        try {
          videoRef.current.pause();
        } catch {
          // Ignore
        }
        videoRef.current.srcObject = null;
      }
      classifierRef.current.reset();
    };
  }, [enabled, requestedFacing, retryNonce]);

  const isCameraLive =
    phase === 'camera_granted' ||
    phase === 'video_ready' ||
    phase === 'model_loading' ||
    phase === 'tracking_ready' ||
    phase === 'hand_detected' ||
    phase === 'tracking_lost' ||
    phase === 'tracking_error';

  const statusLabel = (() => {
    if (hudSnapshot.transformLocked && (phase === 'hand_detected' || phase === 'tracking_ready' || phase === 'tracking_lost')) {
      return 'Transform Locked';
    }
    switch (phase) {
      case 'camera_requesting':
        return 'Initializing camera...';
      case 'camera_granted':
        return 'Camera permission granted...';
      case 'video_ready':
        return 'Camera ready';
      case 'model_loading':
        return 'Camera live · Loading hand tracking...';
      case 'tracking_ready':
        return 'Show your hand to the camera';
      case 'hand_detected':
        return `Hand detected · ${hudSnapshot.gesture.replace(/_/g, ' ')}`;
      case 'tracking_lost':
        return 'Tracking lost · Bring hand into frame';
      case 'camera_error':
        return 'Camera unavailable';
      case 'tracking_error':
        return 'Camera live · Hand tracking unavailable';
      case 'stopped':
        return 'AR session stopped';
      default:
        return 'Standard 3D Mode (Camera Off)';
    }
  })();

  return {
    videoRef,
    containerRef,
    snapshotRef,
    hudSnapshot,
    phase,
    statusLabel,
    errorMessage,
    isCameraLive,
    actualFacing,
    videoDimensions,
    switchCamera,
    retryCamera,
    stopSession,
    lockTransform,
    unlockTransform,
  };
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra AR World — Background Replacement & Hand-Focused Compositor Canvas
 *
 * - Keeps raw camera video untouched when background === 'original' and !handFocusMode
 * - When enabled, lazily loads MediaPipe ImageSegmenter (100% locally) and renders
 *   only the user's hands over clean studio, solid, gradient, cutout, or custom backgrounds
 */

import React, { useEffect, useRef, useState } from 'react';
import type { ImageSegmenter } from '@mediapipe/tasks-vision';
import {
  ArHandFocusCompositor,
  loadSharedImageSegmenter,
} from '../../../../lib/arBackgroundSegmentation';
import type { ArGestureSnapshot } from '../../../../lib/arHandTrackingEngine';
import type { ArBackgroundPreset, ArSegmentationQuality } from '../../../../lib/arWorkspaceStore';

interface ArBackgroundCanvasProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  snapshotRef: React.MutableRefObject<ArGestureSnapshot>;
  isCameraLive: boolean;
  mirrorX: boolean;
  background: ArBackgroundPreset;
  handFocusMode: boolean;
  quality: ArSegmentationQuality;
  customImageUrl: string | null;
  isLowPerfDevice: boolean;
}

export const ArBackgroundCanvas: React.FC<ArBackgroundCanvasProps> = ({
  videoRef,
  snapshotRef,
  isCameraLive,
  mirrorX,
  background,
  handFocusMode,
  quality,
  customImageUrl,
  isLowPerfDevice,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const compositorRef = useRef<ArHandFocusCompositor | null>(null);
  const segmenterRef = useRef<ImageSegmenter | null>(null);
  const customImgRef = useRef<HTMLImageElement | null>(null);
  const [segmenterStatus, setSegmenterStatus] = useState<'idle' | 'ready' | 'fallback'>('idle');

  const needsCompositing = isCameraLive && (background !== 'original' || handFocusMode);

  // Load optional local custom background image into memory
  useEffect(() => {
    if (!customImageUrl) {
      customImgRef.current = null;
      return;
    }
    const img = new Image();
    img.onload = () => {
      customImgRef.current = img;
    };
    img.onerror = () => {
      customImgRef.current = null;
    };
    img.src = customImageUrl;
  }, [customImageUrl]);

  // Lazily load MediaPipe ImageSegmenter only when Hand Focus or background replacement needs ML refinement
  useEffect(() => {
    if (!needsCompositing || quality === 'performance' || isLowPerfDevice) {
      return;
    }
    let cancelled = false;
    loadSharedImageSegmenter()
      .then((seg) => {
        if (cancelled) return;
        segmenterRef.current = seg;
        setSegmenterStatus('ready');
      })
      .catch(() => {
        if (!cancelled) {
          setSegmenterStatus('fallback');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [needsCompositing, quality, isLowPerfDevice]);

  useEffect(() => {
    if (!needsCompositing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!compositorRef.current) {
      compositorRef.current = new ArHandFocusCompositor();
    }

    let rafId = 0;
    let disposed = false;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const scale = quality === 'performance' || isLowPerfDevice ? 0.65 : 1;
      const w = Math.max(2, Math.round(parent.clientWidth * scale));
      const h = Math.max(2, Math.round(parent.clientHeight * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const drawFrame = (nowTs: number) => {
      if (disposed) return;
      const video = videoRef.current;
      if (video && compositorRef.current) {
        compositorRef.current.renderFrame({
          outputCanvas: canvas,
          video,
          hands: snapshotRef.current?.hands || [],
          mirrorX,
          background,
          handFocusMode,
          quality,
          segmenter: segmenterRef.current,
          customImage: customImgRef.current,
          isLowPerfDevice,
          nowTs,
        });
      }
      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [
    needsCompositing,
    videoRef,
    snapshotRef,
    mirrorX,
    background,
    handFocusMode,
    quality,
    isLowPerfDevice,
    segmenterStatus,
  ]);

  if (!needsCompositing) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full z-[2]"
    />
  );
};

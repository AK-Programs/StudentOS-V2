/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 60fps Virtual AR Hand & Cursor Overlay Canvas
 * Draws 21 MediaPipe landmarks, translucent palm, bone connections, pinch progress ring,
 * two-hand transform bridge, and Transform Lock / Unlock indicator directly from snapshotRef.
 */

import React, { useEffect, useRef } from 'react';
import {
  FINGERTIP_INDICES,
  HAND_CONNECTIONS,
  PALM_POLYGON_INDICES,
  type ArGestureSnapshot,
} from '../../../../lib/arHandTrackingEngine';

interface ArVirtualHandOverlayProps {
  snapshotRef: React.MutableRefObject<ArGestureSnapshot>;
  showSkeleton?: boolean;
  active?: boolean;
  dprCap?: number;
  className?: string;
}

export const ArVirtualHandOverlay: React.FC<ArVirtualHandOverlayProps> = ({
  snapshotRef,
  showSkeleton = true,
  active = true,
  dprCap = 2,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const showSkeletonRef = useRef(showSkeleton);
  showSkeletonRef.current = showSkeleton;
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    let rafId = 0;

    const draw = () => {
      const canvas = canvasRef.current;
      const snap = snapshotRef.current;
      if (canvas) {
        const parent = canvas.parentElement;
        const w = parent ? parent.clientWidth : window.innerWidth;
        const h = parent ? parent.clientHeight : window.innerHeight;
        const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
        const targetW = Math.max(1, Math.round(w * dpr));
        const targetH = Math.max(1, Math.round(h * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, w, h);

          if (activeRef.current && snap.trackingActive && snap.hands.length > 0) {
            const isLocked = snap.transformLocked;
            const isPaused = snap.paused;
            const primaryColor = isPaused
              ? '#94a3b8'
              : isLocked
              ? '#f59e0b'
              : snap.gesture === 'pinch' || snap.gesture === 'pinch_drag'
              ? '#10b981'
              : snap.handCount === 2
              ? '#38bdf8'
              : '#22d3ee';

            // Draw skeleton & palm for each tracked hand
            if (showSkeletonRef.current) {
              for (let hi = 0; hi < snap.hands.length; hi++) {
                const hand = snap.hands[hi];
                const pts = hand.viewportLandmarks;
                if (!pts || pts.length < 21) continue;

                // Translucent palm polygon
                ctx.beginPath();
                PALM_POLYGON_INDICES.forEach((idx, i) => {
                  const px = pts[idx].x * w;
                  const py = pts[idx].y * h;
                  if (i === 0) ctx.moveTo(px, py);
                  else ctx.lineTo(px, py);
                });
                ctx.closePath();
                ctx.fillStyle = isLocked
                  ? 'rgba(245, 158, 11, 0.14)'
                  : snap.gesture === 'pinch_drag' || snap.gesture === 'pinch'
                  ? 'rgba(16, 185, 129, 0.16)'
                  : 'rgba(34, 211, 238, 0.12)';
                ctx.fill();

                // Bone connections
                ctx.lineWidth = 2.2;
                ctx.lineCap = 'round';
                ctx.strokeStyle = primaryColor;
                ctx.beginPath();
                for (const [a, b] of HAND_CONNECTIONS) {
                  ctx.moveTo(pts[a].x * w, pts[a].y * h);
                  ctx.lineTo(pts[b].x * w, pts[b].y * h);
                }
                ctx.stroke();

                // Joints
                for (let j = 0; j < 21; j++) {
                  const isTip = (FINGERTIP_INDICES as readonly number[]).includes(j);
                  const r = j === 8 || j === 4 ? 5 : isTip ? 4 : 2.6;
                  ctx.beginPath();
                  ctx.arc(pts[j].x * w, pts[j].y * h, r, 0, Math.PI * 2);
                  ctx.fillStyle = j === 8 ? '#ffffff' : primaryColor;
                  ctx.fill();
                  if (j === 8 || j === 4) {
                    ctx.lineWidth = 1.5;
                    ctx.strokeStyle = '#0f172a';
                    ctx.stroke();
                  }
                }
              }

              // Two-hand bridge line
              if (snap.hands.length === 2) {
                const pA = snap.hands[0].viewportLandmarks[9];
                const pB = snap.hands[1].viewportLandmarks[9];
                ctx.save();
                ctx.setLineDash([6, 6]);
                ctx.lineWidth = 2;
                ctx.strokeStyle = isLocked ? '#f59e0b' : '#38bdf8';
                ctx.beginPath();
                ctx.moveTo(pA.x * w, pA.y * h);
                ctx.lineTo(pB.x * w, pB.y * h);
                ctx.stroke();
                ctx.restore();
              }
            }

            // Lock / Unlock detection ring at midpoint
            if (
              (snap.transformState === 'lock_detection_pending' ||
                snap.transformState === 'unlock_detection_pending') &&
              snap.lockProgress > 0
            ) {
              const cx = snap.cursorX * w;
              const cy = snap.cursorY * h;
              ctx.beginPath();
              ctx.arc(cx, cy, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * snap.lockProgress);
              ctx.lineWidth = 4;
              ctx.strokeStyle =
                snap.transformState === 'lock_detection_pending' ? '#f59e0b' : '#10b981';
              ctx.stroke();
            }

            // Active AR Cursor reticle
            const cx = snap.cursorX * w;
            const cy = snap.cursorY * h;
            ctx.beginPath();
            ctx.arc(cx, cy, snap.gesture === 'pinch' || snap.gesture === 'pinch_drag' ? 11 : 15, 0, Math.PI * 2);
            ctx.lineWidth = 2;
            ctx.strokeStyle = primaryColor;
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff';
            ctx.fill();

            // Accepted gesture ripple
            const age = snap.timestamp - snap.acceptedAt;
            if (snap.acceptedGesture && age >= 0 && age < 420) {
              const t = age / 420;
              ctx.beginPath();
              ctx.arc(cx, cy, 16 + t * 28, 0, Math.PI * 2);
              ctx.lineWidth = 2.5 * (1 - t);
              ctx.strokeStyle =
                snap.acceptedGesture === 'transform_lock'
                  ? `rgba(245, 158, 11, ${1 - t})`
                  : `rgba(16, 185, 129, ${1 - t})`;
              ctx.stroke();
            }
          }
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [snapshotRef, dprCap]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="ar-virtual-hand-overlay"
      className={`pointer-events-none w-full h-full block ${className}`}
    />
  );
};

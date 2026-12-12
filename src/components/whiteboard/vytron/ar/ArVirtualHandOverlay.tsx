/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra AR World — Real-Time Virtual AR Hand Overlay
 * - Renders directly from a high-frequency ref on a transparent <canvas> at 60fps
 *   (zero React re-renders per landmark update!)
 * - Displays all 21 MediaPipe landmarks: palm polygon, 5 fingers, joints, fingertip highlights
 * - Renders active index fingertip cursor, two-hand transform bridge, and gesture-accepted ripple
 * - Toggleable detailed skeleton overlay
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
  showSkeleton: boolean;
  active: boolean;
}

export const ArVirtualHandOverlay: React.FC<ArVirtualHandOverlayProps> = ({
  snapshotRef,
  showSkeleton,
  active,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const showSkeletonRef = useRef(showSkeleton);

  useEffect(() => {
    showSkeletonRef.current = showSkeleton;
  }, [showSkeleton]);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let disposed = false;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, parent.clientWidth);
      const h = Math.max(1, parent.clientHeight);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const draw = (now: number) => {
      if (disposed) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const snap = snapshotRef.current;
      if (snap && snap.trackingActive && snap.hands.length > 0) {
        const isPinch = snap.gesture === 'pinch' || snap.gesture === 'pinch_drag';
        const isFist = snap.gesture === 'closed_fist' || snap.gesture === 'two_hand_lock';
        const isPaused = snap.paused;
        const primaryStroke = isPaused
          ? '#94a3b8'
          : snap.transformLocked || isFist
          ? '#f59e0b'
          : isPinch
          ? '#34d399'
          : '#38bdf8';

        // Two-hand visual transform bridge + lock/unlock radial progress gauge
        if (snap.hands.length === 2) {
          const p0 = snap.hands[0].viewportLandmarks[9];
          const p1 = snap.hands[1].viewportLandmarks[9];
          const mx = ((p0.x + p1.x) / 2) * w;
          const my = ((p0.y + p1.y) / 2) * h;

          ctx.save();
          ctx.beginPath();
          ctx.setLineDash([6, 6]);
          ctx.moveTo(p0.x * w, p0.y * h);
          ctx.lineTo(p1.x * w, p1.y * h);
          ctx.strokeStyle = snap.transformLocked ? '#f59e0b' : '#818cf8';
          ctx.lineWidth = 2.5;
          ctx.stroke();

          if (snap.transformState === 'lock_pending' || snap.transformState === 'unlock_pending') {
            const pct = Math.max(0.05, Math.min(1, snap.lockProgress));
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.arc(mx, my, 24, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
            ctx.lineWidth = 4;
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(mx, my, 24, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
            ctx.strokeStyle = snap.transformState === 'lock_pending' ? '#f59e0b' : '#34d399';
            ctx.lineWidth = 4;
            ctx.stroke();

            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 10px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(snap.transformState === 'lock_pending' ? 'LOCK' : 'OPEN', mx, my);
          }
          ctx.restore();
        }

        // Render each tracked virtual AR hand from real 21 MediaPipe landmarks
        snap.hands.forEach((hand) => {
          const pts = hand.viewportLandmarks;
          if (pts.length < 21) return;

          if (showSkeletonRef.current) {
            // 1. Translucent palm mesh
            ctx.beginPath();
            PALM_POLYGON_INDICES.forEach((idx, i) => {
              const px = pts[idx].x * w;
              const py = pts[idx].y * h;
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            });
            ctx.closePath();
            ctx.fillStyle = isPinch
              ? 'rgba(52, 211, 153, 0.16)'
              : snap.transformLocked || isFist
              ? 'rgba(245, 158, 11, 0.16)'
              : 'rgba(56, 189, 248, 0.15)';
            ctx.fill();

            // 2. Finger bone connections with subtle glow
            ctx.save();
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.strokeStyle = primaryStroke;
            ctx.lineWidth = 3.2;
            ctx.shadowColor = primaryStroke;
            ctx.shadowBlur = 10;
            ctx.beginPath();
            for (const [a, b] of HAND_CONNECTIONS) {
              ctx.moveTo(pts[a].x * w, pts[a].y * h);
              ctx.lineTo(pts[b].x * w, pts[b].y * h);
            }
            ctx.stroke();
            ctx.restore();

            // 3. All 21 finger & palm joints
            for (let i = 0; i < 21; i++) {
              const px = pts[i].x * w;
              const py = pts[i].y * h;
              const isTip = (FINGERTIP_INDICES as readonly number[]).includes(i);
              const radius = isTip ? 5.5 : i === 0 ? 6 : 3.4;

              ctx.beginPath();
              ctx.arc(px, py, radius, 0, Math.PI * 2);
              ctx.fillStyle = isTip ? '#ffffff' : '#0f172a';
              ctx.fill();
              ctx.lineWidth = 2;
              ctx.strokeStyle = isTip ? primaryStroke : '#cbd5e1';
              ctx.stroke();
            }

            // 4. Thumb-to-Index pinch gauge line when close
            const thumbTip = pts[4];
            const indexTip = pts[8];
            const dPx = Math.hypot((thumbTip.x - indexTip.x) * w, (thumbTip.y - indexTip.y) * h);
            if (dPx < 90) {
              ctx.beginPath();
              ctx.moveTo(thumbTip.x * w, thumbTip.y * h);
              ctx.lineTo(indexTip.x * w, indexTip.y * h);
              ctx.strokeStyle = isPinch ? '#34d399' : 'rgba(226, 232, 240, 0.55)';
              ctx.lineWidth = isPinch ? 3 : 1.5;
              ctx.stroke();
            }
          }
        });

        // 5. Primary AR Fingertip Cursor Ring
        const cx = snap.cursorX * w;
        const cy = snap.cursorY * h;
        const ringRadius = isPinch ? 13 : snap.gesture === 'open_palm' ? 22 : 17;

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, ringRadius, 0, Math.PI * 2);
        ctx.strokeStyle = primaryStroke;
        ctx.lineWidth = 2.5;
        ctx.fillStyle = isPinch
          ? 'rgba(52, 211, 153, 0.24)'
          : snap.transformLocked
          ? 'rgba(245, 158, 11, 0.18)'
          : 'rgba(56, 189, 248, 0.14)';
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        if (snap.transformLocked) {
          ctx.fillStyle = '#f59e0b';
          ctx.font = 'bold 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('LOCKED', cx, Math.max(14, cy - ringRadius - 8));
        }

        // Gesture acceptance expanding ripple (350ms)
        const sinceAccepted = now - snap.acceptedAt;
        if (snap.acceptedAt > 0 && sinceAccepted >= 0 && sinceAccepted < 380) {
          const t = sinceAccepted / 380;
          ctx.beginPath();
          ctx.arc(cx, cy, ringRadius + t * 28, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(52, 211, 153, ${(1 - t) * 0.85})`;
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [active, snapshotRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full z-20"
    />
  );
};

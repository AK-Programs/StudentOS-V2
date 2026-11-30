/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Live Animated SVG Overlay Layer for Whiteboard
 * Synchronizes looping SMIL / CSS animated SVG items precisely with Konva stage pan/zoom/rotation/scale
 * while staying pointer-events-none so Konva selection, drag, and Transformer remain seamless.
 */

import React, { useMemo } from 'react';
import type { ShapeObj } from '../Whiteboard2';

interface AnimatedSvgOverlayProps {
  shapes: ShapeObj[];
  stagePos: { x: number; y: number };
  stageScale: number;
}

function buildSvgDataUrl(rawSvg: string, isPlaying: boolean): string {
  let svg = String(rawSvg || '').trim();
  if (!svg) return '';
  if (!/xmlns=/i.test(svg)) {
    svg = svg.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  if (!isPlaying) {
    // Freeze CSS animations and SMIL declarative repeats cleanly without executing scripts
    svg = svg.replace(/<animate\b([^>]*?)repeatCount\s*=\s*["']indefinite["']/gi, '<animate$1repeatCount="0" begin="indefinite"');
    svg = svg.replace(/<animateTransform\b([^>]*?)repeatCount\s*=\s*["']indefinite["']/gi, '<animateTransform$1repeatCount="0" begin="indefinite"');
    svg = svg.replace(/<animateMotion\b([^>]*?)repeatCount\s*=\s*["']indefinite["']/gi, '<animateMotion$1repeatCount="0" begin="indefinite"');
    svg = svg.replace(/<\/svg>/i, '<style>*{animation-play-state:paused!important;}</style></svg>');
  }
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const AnimatedSvgOverlay: React.FC<AnimatedSvgOverlayProps> = ({
  shapes,
  stagePos,
  stageScale
}) => {
  const animatedItems = useMemo(
    () =>
      shapes
        .filter((s) => Boolean(s.animationSvg && s.animationSvg.trim()))
        .map((s) => {
          const isPlaying = s.isPlaying !== false;
          return {
            shape: s,
            isPlaying,
            dataUrl: buildSvgDataUrl(s.animationSvg!, isPlaying)
          };
        }),
    [shapes]
  );

  if (animatedItems.length === 0) return null;

  return (
    <div
      className="absolute inset-0 pointer-events-none overflow-hidden"
      style={{ zIndex: 8 }}
      aria-hidden="true"
    >
      {animatedItems.map(({ shape, dataUrl, isPlaying }) => {
        const w = Math.abs(shape.width || 360);
        const h = Math.abs(shape.height || 240);
        const sx = shape.scaleX ?? 1;
        const sy = shape.scaleY ?? 1;
        const screenX = stagePos.x + shape.x * stageScale;
        const screenY = stagePos.y + shape.y * stageScale;
        const rot = shape.rotation || 0;

        return (
          <div
            key={`anim_${shape.id}_${isPlaying ? 'play' : 'pause'}`}
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: `${w}px`,
              height: `${h}px`,
              transformOrigin: '0 0',
              transform: `translate(${screenX}px, ${screenY}px) scale(${stageScale * sx}, ${stageScale * sy}) rotate(${rot}deg)`
            }}
            className="rounded-xl overflow-hidden shadow-lg border border-indigo-400/30 bg-slate-950/90"
          >
            <img
              src={dataUrl}
              alt={shape.animationTitle || 'Animated Whiteboard Diagram'}
              className="w-full h-full object-contain block"
              draggable={false}
            />
          </div>
        );
      })}
    </div>
  );
};

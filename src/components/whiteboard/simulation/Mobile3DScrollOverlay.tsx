/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Mobile3DScrollOverlay
 * Small-screen (<768px) right-edge vertical scroll strip for 3D WebGL viewports.
 * - Allows vertical page/modal scrolling (`touch-action: pan-y`) without rotating the 3D camera.
 * - Automatically hides when the user touches or drags the 3D canvas, leaving one dark round floating button.
 * - Tapping that dark round button restores the scroll strip; the next 3D canvas touch hides it again.
 */

import React, { useState, useCallback } from 'react';
import { ChevronsUpDown } from 'lucide-react';

interface Mobile3DScrollOverlayProps {
  visibleStrip?: boolean;
  onShowStrip?: () => void;
  isStripOpen: boolean;
  onOpenStrip: () => void;
}

export function useMobile3DScrollStrip() {
  const [isStripOpen, setIsStripOpen] = useState(true);

  const handleCanvasTouchStart = useCallback(() => {
    setIsStripOpen(false);
  }, []);

  const handleReopenStrip = useCallback(() => {
    setIsStripOpen(true);
  }, []);

  return {
    isStripOpen,
    handleCanvasTouchStart,
    handleReopenStrip,
  };
}

export const Mobile3DScrollOverlay: React.FC<
  Pick<Mobile3DScrollOverlayProps, 'isStripOpen' | 'onOpenStrip'>
> = ({ isStripOpen, onOpenStrip }) => {
  return (
    <div className="md:hidden pointer-events-none absolute inset-0 z-30">
      {isStripOpen ? (
        <div
          aria-label="Scroll page area"
          data-mobile-scroll-strip="true"
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          style={{ touchAction: 'pan-y' }}
          className="pointer-events-auto absolute right-0 top-10 bottom-24 w-8 flex flex-col items-center justify-center rounded-l-xl bg-slate-950/35 border-l border-white/15 backdrop-blur-[1px]"
        >
          <div className="flex flex-col items-center gap-1.5 py-2 text-slate-200/80 select-none">
            <ChevronsUpDown className="w-4 h-4" />
            <span className="w-1 h-1 rounded-full bg-white/50" />
            <span className="w-1 h-1 rounded-full bg-white/50" />
            <span className="w-1 h-1 rounded-full bg-white/50" />
          </div>
        </div>
      ) : (
        <button
          type="button"
          aria-label="Show page scroll strip"
          data-mobile-scroll-toggle="true"
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onOpenStrip();
          }}
          className="pointer-events-auto absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-slate-950/90 hover:bg-slate-900 border border-slate-600/80 text-slate-200 shadow-lg flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
          title="Show page scroll strip"
        >
          <ChevronsUpDown className="w-4 h-4" />
        </button>
      )}
    </div>
  );
};

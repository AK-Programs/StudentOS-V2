/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Slide Thumbnails Drawer / Strip for Veylentra Whiteboard
 * Renders live cached miniature SVG previews of actual slide content.
 */

import React, { useMemo } from 'react';
import { Plus, Copy, Trash2, X, Layers } from 'lucide-react';
import type { Slide } from '../Whiteboard2';
import { getCachedSlideThumbnailDataUrl } from '../../lib/whiteboardThumbnail';

interface SlideThumbnailsPanelProps {
  isOpen: boolean;
  slides: Slide[];
  currentSlideIndex: number;
  backgroundColor: string;
  onSelectSlide: (index: number) => void;
  onAddSlide: () => void;
  onDuplicateSlide: (index: number) => void;
  onDeleteSlide: (index: number) => void;
  onRenameSlide?: (index: number, title: string) => void;
  onClose: () => void;
  isDarkTheme?: boolean;
}

export const SlideThumbnailsPanel: React.FC<SlideThumbnailsPanelProps> = ({
  isOpen,
  slides,
  currentSlideIndex,
  backgroundColor,
  onSelectSlide,
  onAddSlide,
  onDuplicateSlide,
  onDeleteSlide,
  onClose,
  isDarkTheme = true
}) => {
  const thumbnails = useMemo(
    () =>
      slides.map((slide) => ({
        id: slide.id,
        title: slide.title || '',
        shapeCount: slide.shapes?.length || 0,
        lineCount: slide.lines?.length || 0,
        dataUrl: getCachedSlideThumbnailDataUrl(slide, slide.backgroundColor || backgroundColor)
      })),
    [slides, backgroundColor]
  );

  if (!isOpen) return null;

  return (
    <aside
      aria-label="Slide Thumbnails"
      className={`fixed sm:static right-0 top-14 sm:top-0 bottom-16 sm:bottom-0 z-30 w-64 sm:w-56 shrink-0 border-l flex flex-col select-none shadow-2xl sm:shadow-none ${
        isDarkTheme
          ? 'bg-slate-900/95 border-slate-800 text-slate-100'
          : 'bg-white/95 border-slate-200 text-slate-900'
      }`}
    >
      <div
        className={`px-3 py-2.5 border-b flex items-center justify-between shrink-0 ${
          isDarkTheme ? 'border-slate-800' : 'border-slate-200'
        }`}
      >
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-indigo-400" />
          <span className="text-xs font-bold uppercase tracking-wider">Slides</span>
          <span
            className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded ${
              isDarkTheme ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {slides.length}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onAddSlide}
            title="New Slide"
            className="p-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close Slide Drawer"
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              isDarkTheme ? 'text-slate-400 hover:bg-slate-800 hover:text-white' : 'text-slate-500 hover:bg-slate-100'
            }`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5 custom-scrollbar">
        {thumbnails.map((thumb, idx) => {
          const isActive = idx === currentSlideIndex;
          return (
            <div
              key={`${thumb.id}_${idx}`}
              onClick={() => onSelectSlide(idx)}
              className={`group rounded-xl border p-1.5 transition-all cursor-pointer ${
                isActive
                  ? 'border-indigo-500 ring-2 ring-indigo-500/30 bg-indigo-500/10'
                  : isDarkTheme
                  ? 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                  : 'border-slate-200 bg-slate-50 hover:border-slate-300'
              }`}
            >
              <div className="relative aspect-[16/10] w-full rounded-lg overflow-hidden border border-slate-700/40 bg-slate-950">
                <img
                  src={thumb.dataUrl}
                  alt={`Slide ${idx + 1} preview`}
                  className="w-full h-full object-cover pointer-events-none"
                  draggable={false}
                />
                <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/85 text-[10px] font-mono tabular-nums font-bold text-slate-200 border border-white/10">
                  {idx + 1}
                </span>
                <div className="absolute top-1.5 right-1.5 flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDuplicateSlide(idx);
                    }}
                    title="Duplicate Slide"
                    className="p-1 rounded bg-slate-900/90 text-slate-300 hover:text-white hover:bg-indigo-600 transition-colors cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  {slides.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSlide(idx);
                      }}
                      title="Delete Slide"
                      className="p-1 rounded bg-slate-900/90 text-slate-300 hover:text-white hover:bg-rose-600 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-1.5 px-1 flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold truncate">
                  {thumb.title || `Slide ${idx + 1}`}
                </span>
                <span
                  className={`text-[10px] font-mono tabular-nums shrink-0 ${
                    isDarkTheme ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  {thumb.shapeCount + thumb.lineCount} obj
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra AR World — Smart Interactive AR Virtual Keyboard
 *
 * - Supports full QWERTY + Symbols/Numbers layout, Shift, Space, Backspace, Clear, Enter/Submit
 * - Automatically positions top or bottom based on focused input Y coordinate so it never covers active inputs
 * - Keeps password inputs masked in its preview bar
 * - All keys expose [data-ar-key] and preventDefault on mousedown so AR hand pinch clicks work without blurring inputs
 */

import React, { useState } from 'react';
import { ArrowUpCircle, Delete, Keyboard, Lock, Send, Sparkles, X } from 'lucide-react';

interface ArVirtualKeyboardProps {
  visible: boolean;
  shiftActive: boolean;
  onToggleShift: () => void;
  onKey: (key: string) => void;
  onClose: () => void;
  activeInputLabel?: string | null;
  activeInputValuePreview?: string;
  isPassword?: boolean;
  isPhone?: boolean;
  preferTopDock?: boolean;
}

const ALPHA_ROWS: string[][] = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', '.', ','],
];

const SYMBOL_ROWS: string[][] = [
  ['!', '@', '#', '$', '%', '^', '&', '*', '(', ')'],
  ['-', '_', '=', '+', '[', ']', '{', '}', '/', '\\'],
  [':', ';', '"', "'", '<', '>', '?', '|', '~'],
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
];

export const ArVirtualKeyboard: React.FC<ArVirtualKeyboardProps> = ({
  visible,
  shiftActive,
  onToggleShift,
  onKey,
  onClose,
  activeInputLabel,
  activeInputValuePreview = '',
  isPassword = false,
  isPhone = false,
  preferTopDock = false,
}) => {
  const [symbolLayer, setSymbolLayer] = useState(false);

  if (!visible) return null;

  const rows = symbolLayer ? SYMBOL_ROWS : ALPHA_ROWS;
  const maskedPreview = isPassword
    ? '•'.repeat(Math.min(24, activeInputValuePreview.length))
    : activeInputValuePreview.slice(-48);

  return (
    <div
      data-ar-keyboard="true"
      className={`fixed left-1/2 -translate-x-1/2 z-[82] w-[min(700px,96vw)] rounded-2xl bg-slate-950/95 border border-sky-500/55 shadow-2xl ${
        isPhone ? 'p-2 space-y-1' : 'p-3 space-y-1.5'
      } ${preferTopDock ? 'top-14' : 'bottom-3'}`}
    >
      {/* Target input preview bar (password fields strictly masked) */}
      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300 pb-1 border-b border-slate-800">
        <div className="flex items-center gap-1.5 min-w-0">
          <Keyboard className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="font-semibold text-sky-300 truncate">
            {activeInputLabel ? `Typing into: ${activeInputLabel}` : 'AR Keyboard — Pinch or tap any input field'}
          </span>
          {isPassword && (
            <span className="px-1.5 py-0.5 rounded bg-amber-950/90 border border-amber-500/40 text-amber-300 text-[10px] inline-flex items-center gap-1 shrink-0">
              <Lock className="w-2.5 h-2.5" /> Masked
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {maskedPreview && (
            <span className="hidden sm:inline-block max-w-[190px] truncate px-2 py-0.5 rounded bg-slate-900 border border-slate-800 font-mono text-[10px] text-slate-200">
              {maskedPreview}
            </span>
          )}
          <button
            type="button"
            data-ar-key="DONE"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onClose}
            className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>Hide</span>
          </button>
        </div>
      </div>

      {/* Main Key Rows */}
      {rows.map((row, rIdx) => (
        <div key={rIdx} className="flex justify-center gap-1">
          {row.map((key) => {
            const label = !symbolLayer && shiftActive ? key.toUpperCase() : key;
            return (
              <button
                key={key}
                type="button"
                data-ar-key={key}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onKey(key)}
                className={`flex-1 max-w-[54px] ${
                  isPhone ? 'h-9 text-xs' : 'h-10 text-sm'
                } rounded-lg bg-slate-900 hover:bg-sky-700 active:bg-sky-600 border border-slate-700 font-semibold text-white cursor-pointer transition-colors`}
              >
                {label}
              </button>
            );
          })}
        </div>
      ))}

      {/* Control Row */}
      <div className="flex items-center justify-center gap-1.5 pt-0.5">
        <button
          type="button"
          data-ar-key="SHIFT"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onToggleShift}
          className={`px-2.5 sm:px-3 ${
            isPhone ? 'h-9' : 'h-10'
          } rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
            shiftActive
              ? 'bg-indigo-600 border-indigo-400 text-white'
              : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
          }`}
        >
          <ArrowUpCircle className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Shift</span>
        </button>

        <button
          type="button"
          data-ar-key="SYMBOLS"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setSymbolLayer((s) => !s)}
          className={`px-2.5 ${
            isPhone ? 'h-9' : 'h-10'
          } rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
            symbolLayer
              ? 'bg-sky-700 border-sky-400 text-white'
              : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{symbolLayer ? 'ABC' : '?123'}</span>
        </button>

        <button
          type="button"
          data-ar-key="SPACE"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onKey('SPACE')}
          className={`flex-1 max-w-xs ${
            isPhone ? 'h-9' : 'h-10'
          } rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer`}
        >
          Space
        </button>

        <button
          type="button"
          data-ar-key="BACKSPACE"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onKey('BACKSPACE')}
          className={`px-2.5 sm:px-3 ${
            isPhone ? 'h-9' : 'h-10'
          } rounded-lg bg-slate-900 hover:bg-rose-900 border border-slate-700 text-xs font-semibold text-rose-200 flex items-center gap-1 cursor-pointer`}
        >
          <Delete className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Back</span>
        </button>

        <button
          type="button"
          data-ar-key="CLEAR"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onKey('CLEAR')}
          className={`hidden sm:inline-flex items-center px-2.5 ${
            isPhone ? 'h-9' : 'h-10'
          } rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-300 cursor-pointer`}
        >
          Clear
        </button>

        <button
          type="button"
          data-ar-key="ENTER"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onKey('ENTER')}
          className={`px-3 sm:px-4 ${
            isPhone ? 'h-9' : 'h-10'
          } rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer`}
        >
          <Send className="w-3.5 h-3.5" />
          <span>Enter</span>
        </button>
      </div>
    </div>
  );
};

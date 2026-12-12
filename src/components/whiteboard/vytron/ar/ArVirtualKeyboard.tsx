/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra AR Virtual Keyboard
 * Supports real text input into active website fields (search, login, assignments, Goals, chat),
 * password masking awareness, Shift/Caps, Numbers & Symbols layer, Enter submit, Backspace,
 * AR Hand cursor hover highlight + pinch press, and touch/mouse click.
 */

import React, { useMemo, useState } from 'react';
import { CornerDownLeft, Delete, ArrowUp, X, Keyboard as KeyboardIcon } from 'lucide-react';

interface ArVirtualKeyboardProps {
  visible: boolean;
  targetLabel?: string;
  isPasswordField?: boolean;
  isCompactMobile?: boolean;
  dockPosition?: 'bottom' | 'top';
  onKey: (key: string) => void;
  onClose: () => void;
  onToggleDock?: () => void;
}

const ROWS_LOWER = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['SHIFT', 'z', 'x', 'c', 'v', 'b', 'n', 'm', 'BACKSPACE'],
];

const ROWS_UPPER = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['SHIFT', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACKSPACE'],
];

const ROWS_SYMBOLS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['@', '#', '$', '%', '&', '-', '+', '(', ')', '/'],
  ['SYM', '*', '"', "'", ':', ';', '!', '?', 'BACKSPACE'],
];

export const ArVirtualKeyboard: React.FC<ArVirtualKeyboardProps> = ({
  visible,
  targetLabel = 'Active Field',
  isPasswordField = false,
  isCompactMobile = false,
  dockPosition = 'bottom',
  onKey,
  onClose,
  onToggleDock,
}) => {
  const [shiftMode, setShiftMode] = useState<'off' | 'once' | 'caps'>('off');
  const [symbolLayer, setSymbolLayer] = useState(false);

  const rows = useMemo(() => {
    if (symbolLayer) return ROWS_SYMBOLS;
    return shiftMode === 'off' ? ROWS_LOWER : ROWS_UPPER;
  }, [symbolLayer, shiftMode]);

  if (!visible) return null;

  const handlePress = (keyVal: string) => {
    if (keyVal === 'SHIFT') {
      setShiftMode((prev) => (prev === 'off' ? 'once' : prev === 'once' ? 'caps' : 'off'));
      return;
    }
    if (keyVal === 'SYM') {
      setSymbolLayer((v) => !v);
      return;
    }
    onKey(keyVal);
    if (shiftMode === 'once' && keyVal.length === 1) {
      setShiftMode('off');
    }
  };

  return (
    <div
      data-testid="ar-virtual-keyboard"
      data-ar-keyboard="true"
      className={`fixed left-1/2 -translate-x-1/2 z-50 w-[min(680px,96vw)] rounded-2xl bg-slate-950/95 border border-sky-500/40 shadow-2xl p-2 sm:p-3 space-y-1.5 select-none ${
        dockPosition === 'top' ? 'top-14' : isCompactMobile ? 'bottom-16' : 'bottom-20'
      }`}
    >
      {/* Header Strip */}
      <div className="flex items-center justify-between gap-2 px-1.5 pb-1 border-b border-slate-800/80 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <KeyboardIcon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="font-semibold text-slate-200 truncate">
            AR Keyboard · {targetLabel}
          </span>
          {isPasswordField && (
            <span className="text-[10px] font-mono text-amber-300 shrink-0">Masked Password</span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onToggleDock && (
            <button
              type="button"
              data-ar-clickable="true"
              onClick={onToggleDock}
              className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-medium text-slate-300 cursor-pointer"
            >
              {dockPosition === 'bottom' ? 'Move Top' : 'Move Bottom'}
            </button>
          )}
          <button
            type="button"
            data-testid="ar-keyboard-close"
            data-ar-clickable="true"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-950/70 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
            aria-label="Hide AR Keyboard"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Key Rows */}
      <div className="space-y-1.5">
        {rows.map((row, rIdx) => (
          <div key={rIdx} className="flex items-center justify-center gap-1 sm:gap-1.5">
            {row.map((key) => {
              const isShift = key === 'SHIFT';
              const isBack = key === 'BACKSPACE';
              const isSym = key === 'SYM';
              return (
                <button
                  key={key}
                  type="button"
                  data-ar-clickable="true"
                  data-ar-key={key}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handlePress(key)}
                  className={`min-h-[38px] sm:min-h-[42px] rounded-xl font-semibold text-xs sm:text-sm transition-colors cursor-pointer flex items-center justify-center border ${
                    isShift || isBack || isSym
                      ? shiftMode !== 'off' && isShift
                        ? 'px-2.5 sm:px-3.5 bg-sky-600 text-white border-sky-400'
                        : 'px-2.5 sm:px-3.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                      : 'flex-1 max-w-[54px] bg-slate-900 hover:bg-sky-600/30 hover:border-sky-400 text-white border-slate-800'
                  }`}
                >
                  {isShift ? (
                    <span className="inline-flex items-center gap-1">
                      <ArrowUp className="w-3.5 h-3.5" />
                      {shiftMode === 'caps' && <span className="text-[10px]">CAPS</span>}
                    </span>
                  ) : isBack ? (
                    <Delete className="w-4 h-4" />
                  ) : isSym ? (
                    'ABC'
                  ) : (
                    key
                  )}
                </button>
              );
            })}
          </div>
        ))}

        {/* Space / Punctuation / Enter Row */}
        <div className="flex items-center gap-1.5 pt-0.5">
          <button
            type="button"
            data-ar-clickable="true"
            data-ar-key="SYM_TOGGLE"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setSymbolLayer((v) => !v)}
            className="min-h-[38px] sm:min-h-[42px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
          >
            {symbolLayer ? 'ABC' : '?123'}
          </button>
          <button
            type="button"
            data-ar-clickable="true"
            data-ar-key="."
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handlePress('.')}
            className="min-h-[38px] sm:min-h-[42px] px-3 rounded-xl bg-slate-900 hover:bg-sky-600/30 border border-slate-800 text-sm font-semibold text-white cursor-pointer"
          >
            .
          </button>
          <button
            type="button"
            data-ar-clickable="true"
            data-ar-key=" "
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handlePress(' ')}
            className="flex-1 min-h-[38px] sm:min-h-[42px] rounded-xl bg-slate-900 hover:bg-sky-600/30 border border-slate-800 text-xs font-semibold text-slate-300 cursor-pointer"
          >
            Space
          </button>
          <button
            type="button"
            data-ar-clickable="true"
            data-ar-key="@"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handlePress('@')}
            className="min-h-[38px] sm:min-h-[42px] px-3 rounded-xl bg-slate-900 hover:bg-sky-600/30 border border-slate-800 text-sm font-semibold text-white cursor-pointer"
          >
            @
          </button>
          <button
            type="button"
            data-ar-clickable="true"
            data-ar-key="ENTER"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handlePress('ENTER')}
            className="min-h-[38px] sm:min-h-[42px] px-4 rounded-xl bg-sky-600 hover:bg-sky-500 border border-sky-400 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>Enter</span>
            <CornerDownLeft className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

import React, { useState, useEffect, useRef } from 'react';
import {
  MousePointer2,
  Hand,
  Pen,
  Highlighter,
  Eraser,
  Square,
  Circle,
  Triangle,
  Minus,
  ArrowUpRight,
  Type,
  Sparkles,
  Sigma,
  Compass,
  Ruler,
  Star,
  Pentagon,
  Hexagon,
  Pencil,
  Ban,
  Slash,
  ChevronsRight,
  Trash2
} from 'lucide-react';
import { isInkTool as checkIsInkTool, InkToolType } from '../../lib/whiteboardInk';

export type WhiteboardToolType =
  | 'pen'
  | 'fountain_pen'
  | 'brush_pen'
  | 'calligraphy_pen'
  | 'pencil'
  | 'marker'
  | 'highlighter'
  | 'eraser'
  | 'object_eraser'
  | 'area_eraser'
  | 'select'
  | 'pan'
  | 'shape'
  | 'formula_pen';

export type WhiteboardShapeType =
  | 'rect'
  | 'square'
  | 'circle'
  | 'ellipse'
  | 'triangle'
  | 'line'
  | 'arrow'
  | 'pentagon'
  | 'polygon'
  | 'star'
  | 'ruler-15'
  | 'ruler-30'
  | 'protractor'
  | 'compass'
  | 'setsquare-45'
  | 'setsquare-30-60'
  | 'geometry'
  | 'text'
  | 'ruler'
  | 'setsquare'
  | 'divider'
  | 'angle-meter';

interface WhiteboardToolRailProps {
  tool: WhiteboardToolType;
  shapeType: WhiteboardShapeType;
  selectionMode: 'intersect' | 'contain';
  brushColor: string;
  brushSize: number;
  shapeFill: string;
  eraserSize: number;
  subToolbarOpen: boolean;
  onSetSubToolbarOpen: (open: boolean) => void;
  onSelectTool: (t: WhiteboardToolType) => void;
  onSelectShape: (s: WhiteboardShapeType) => void;
  onToggleSelectionMode: () => void;
  onChangeBrushColor: (c: string) => void;
  onChangeBrushSize: (size: number) => void;
  onChangeShapeFill: (fill: string) => void;
  onChangeEraserSize: (size: number) => void;
  onOpenMagicPen: () => void;
  onClearCurrentSlide: () => void;
}

const SWATCHES = [
  '#ffffff',
  '#0f172a',
  '#ef4444',
  '#38bdf8',
  '#10b981',
  '#f59e0b',
  '#a855f7',
  '#f97316'
];

const FILL_SWATCHES = [
  'transparent',
  '#38bdf8',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#a855f7',
  '#ffffff',
  '#1e293b'
];

const PEN_TYPES: Array<{ id: InkToolType; label: string; short: string }> = [
  { id: 'pen', label: 'Ballpoint Ink Pen', short: 'Ballpoint' },
  { id: 'fountain_pen', label: 'Fountain Pen (Pressure Nib)', short: 'Fountain' },
  { id: 'brush_pen', label: 'Brush Pen (Expressive Taper)', short: 'Brush' },
  { id: 'calligraphy_pen', label: 'Calligraphy Chisel Nib (38°)', short: 'Calligraphy' },
  { id: 'pencil', label: 'Graphite Pencil (Textured)', short: 'Pencil' },
  { id: 'marker', label: 'Dry-Erase Marker', short: 'Marker' },
  { id: 'highlighter', label: 'Chisel Highlighter', short: 'Highlighter' },
  { id: 'formula_pen', label: 'Formula Pen (OCR)', short: 'Formula' }
];

const GEOMETRY_SHAPES: Array<{ id: WhiteboardShapeType; label: string; icon: React.ReactNode }> = [
  { id: 'rect', label: 'Rectangle', icon: <Square className="w-4 h-4" /> },
  { id: 'square', label: 'Square', icon: <Square className="w-3.5 h-3.5" /> },
  { id: 'circle', label: 'Circle', icon: <Circle className="w-4 h-4" /> },
  { id: 'ellipse', label: 'Ellipse', icon: <Circle className="w-4 h-3" /> },
  { id: 'triangle', label: 'Triangle', icon: <Triangle className="w-4 h-4" /> },
  { id: 'line', label: 'Line', icon: <Minus className="w-4 h-4" /> },
  { id: 'arrow', label: 'Arrow', icon: <ArrowUpRight className="w-4 h-4" /> },
  { id: 'pentagon', label: 'Pentagon', icon: <Pentagon className="w-4 h-4" /> },
  { id: 'polygon', label: 'Hexagon', icon: <Hexagon className="w-4 h-4" /> },
  { id: 'star', label: 'Star', icon: <Star className="w-4 h-4" /> }
];

const MATH_INSTRUMENTS: Array<{ id: WhiteboardShapeType; label: string }> = [
  { id: 'ruler-15', label: '15 cm Ruler' },
  { id: 'ruler-30', label: '30 cm Ruler' },
  { id: 'protractor', label: 'Protractor' },
  { id: 'compass', label: 'Compass' },
  { id: 'setsquare-45', label: '45° Set Square' },
  { id: 'setsquare-30-60', label: '30°/60° Set Square' },
  { id: 'divider', label: 'Divider' },
  { id: 'angle-meter', label: 'Angle Meter' }
];

export const WhiteboardToolRail: React.FC<WhiteboardToolRailProps> = ({
  tool,
  shapeType,
  selectionMode,
  brushColor,
  brushSize,
  shapeFill,
  eraserSize,
  subToolbarOpen,
  onSetSubToolbarOpen,
  onSelectTool,
  onSelectShape,
  onToggleSelectionMode,
  onChangeBrushColor,
  onChangeBrushSize,
  onChangeShapeFill,
  onChangeEraserSize,
  onOpenMagicPen,
  onClearCurrentSlide
}) => {
  const [openPopover, setOpenPopover] = useState<'shapes_more' | null>(null);
  const [clearSlideProgress, setClearSlideProgress] = useState(0);
  const [isDraggingClear, setIsDraggingClear] = useState(false);
  const clearTrackRef = useRef<HTMLDivElement>(null);
  const clearDragPointerIdRef = useRef<number | null>(null);
  const clearStartXRef = useRef(0);
  const railWrapperRef = useRef<HTMLDivElement>(null);

  const isInkTool = checkIsInkTool(tool);
  const isEraserTool = tool === 'eraser' || tool === 'object_eraser' || tool === 'area_eraser';
  const isShapeTool = tool === 'shape' && shapeType !== 'text';

  useEffect(() => {
    if (!subToolbarOpen || !isEraserTool) {
      setClearSlideProgress(0);
      setIsDraggingClear(false);
      clearDragPointerIdRef.current = null;
    }
  }, [subToolbarOpen, isEraserTool]);

  useEffect(() => {
    if (!subToolbarOpen && !openPopover) return;
    const handleOutsidePointerDown = (e: PointerEvent) => {
      if (!railWrapperRef.current) return;
      if (!railWrapperRef.current.contains(e.target as Node)) {
        onSetSubToolbarOpen(false);
        setOpenPopover(null);
      }
    };
    document.addEventListener('pointerdown', handleOutsidePointerDown, true);
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointerDown, true);
    };
  }, [subToolbarOpen, openPopover, onSetSubToolbarOpen]);

  return (
    <div ref={railWrapperRef}>
      {/* 1. CONTEXTUAL SUB-CONTROLS DOCK (Auto-hides on outside click / canvas start; opens on tool tap) */}
      {subToolbarOpen && (isInkTool || isShapeTool || isEraserTool) && (
        <div
          data-testid="active-tool-controls"
          className="fixed bottom-[68px] sm:bottom-[72px] left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-16px)] bg-slate-900/95 border border-slate-700/90 rounded-2xl px-3 py-1.5 shadow-2xl backdrop-blur-md flex flex-wrap items-center justify-center gap-2 text-xs text-slate-200"
        >
          {/* PEN SUB-CONTROLS: Type, Size, Color */}
          {isInkTool && (
            <>
              <div className="flex items-center gap-1 pr-2 border-r border-slate-700/80">
                {PEN_TYPES.map((pt) => (
                  <button
                    key={pt.id}
                    type="button"
                    onClick={() => onSelectTool(pt.id)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                      tool === pt.id
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700 hover:text-white'
                    }`}
                    title={pt.label}
                  >
                    {pt.short}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 pr-2 border-r border-slate-700/80">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Size</span>
                {[2, 4, 8, 14].map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => onChangeBrushSize(sz)}
                    className={`w-6 h-6 rounded-md text-[10px] font-mono font-bold flex items-center justify-center cursor-pointer transition-colors ${
                      brushSize === sz
                        ? 'bg-sky-500/25 text-sky-300 border border-sky-400/60'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                    title={`${sz}px`}
                  >
                    {sz}
                  </button>
                ))}
                <input
                  type="range"
                  min={1}
                  max={24}
                  value={brushSize}
                  onChange={(e) => onChangeBrushSize(parseInt(e.target.value, 10))}
                  className="w-16 sm:w-20 accent-indigo-500 cursor-pointer"
                  aria-label="Pen stroke size"
                />
                <span className="text-[11px] font-mono text-sky-300 w-7 text-right">{brushSize}px</span>
              </div>

              <div className="flex items-center gap-1">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold mr-0.5">Color</span>
                {SWATCHES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onChangeBrushColor(c)}
                    className={`w-5 h-5 rounded-full border-2 transition-transform cursor-pointer ${
                      brushColor.toLowerCase() === c.toLowerCase()
                        ? 'border-indigo-400 scale-110 ring-1 ring-white/50'
                        : 'border-slate-600'
                    }`}
                    style={{ backgroundColor: c }}
                    title={`Color ${c}`}
                    aria-label={`Color ${c}`}
                  />
                ))}
                <input
                  type="color"
                  value={brushColor.slice(0, 7)}
                  onChange={(e) => onChangeBrushColor(e.target.value)}
                  className="w-6 h-6 rounded-md bg-transparent border border-slate-600 cursor-pointer p-0"
                  title="Custom Pen Color"
                  aria-label="Custom Pen Color"
                />
              </div>
            </>
          )}

          {/* SHAPE SUB-CONTROLS: Type, Size, Color, Fill */}
          {isShapeTool && (
            <>
              <div className="relative flex items-center gap-1 pr-2 border-r border-slate-700/80">
                {GEOMETRY_SHAPES.slice(0, 7).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectTool('shape');
                      onSelectShape(item.id);
                    }}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      shapeType === item.id
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700 hover:text-white'
                    }`}
                    title={item.label}
                    aria-label={item.label}
                  >
                    {item.icon}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setOpenPopover((p) => (p === 'shapes_more' ? null : 'shapes_more'))}
                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                    openPopover === 'shapes_more'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                  title="More Shapes & Math Instruments"
                >
                  <Compass className="w-3.5 h-3.5 text-sky-300" />
                  <span>More</span>
                </button>

                {openPopover === 'shapes_more' && (
                  <div className="absolute left-0 bottom-full mb-2 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-3 w-64 z-50 max-h-[60vh] overflow-y-auto">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                      More Shapes
                    </div>
                    <div className="grid grid-cols-2 gap-1 mb-3">
                      {GEOMETRY_SHAPES.slice(7).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            onSelectTool('shape');
                            onSelectShape(item.id);
                            setOpenPopover(null);
                          }}
                          className={`flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-left cursor-pointer transition-colors ${
                            shapeType === item.id ? 'bg-indigo-600 text-white' : 'text-slate-200 hover:bg-slate-800'
                          }`}
                        >
                          {item.icon}
                          <span>{item.label}</span>
                        </button>
                      ))}
                    </div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-2 pt-2 border-t border-slate-800 flex items-center gap-1.5">
                      <Compass className="w-3 h-3 text-sky-400" />
                      Math Instruments
                    </div>
                    <div className="grid grid-cols-1 gap-1">
                      {MATH_INSTRUMENTS.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            onSelectTool('shape');
                            onSelectShape(item.id);
                            setOpenPopover(null);
                          }}
                          className={`flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-left cursor-pointer transition-colors ${
                            shapeType === item.id ? 'bg-indigo-600 text-white' : 'text-slate-200 hover:bg-slate-800'
                          }`}
                        >
                          <Ruler className="w-3.5 h-3.5 text-sky-400" />
                          <span>{item.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 pr-2 border-r border-slate-700/80">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Size</span>
                <input
                  type="range"
                  min={1}
                  max={20}
                  value={brushSize}
                  onChange={(e) => onChangeBrushSize(parseInt(e.target.value, 10))}
                  className="w-16 sm:w-20 accent-indigo-500 cursor-pointer"
                  aria-label="Shape border size"
                />
                <span className="text-[11px] font-mono text-sky-300 w-7 text-right">{brushSize}px</span>
              </div>

              <div className="flex items-center gap-1 pr-2 border-r border-slate-700/80">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold mr-0.5">Stroke</span>
                {SWATCHES.slice(0, 6).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onChangeBrushColor(c)}
                    className={`w-5 h-5 rounded-full border-2 cursor-pointer transition-transform ${
                      brushColor.toLowerCase() === c.toLowerCase()
                        ? 'border-indigo-400 scale-110 ring-1 ring-white/50'
                        : 'border-slate-600'
                    }`}
                    style={{ backgroundColor: c }}
                    title={`Stroke color ${c}`}
                    aria-label={`Stroke color ${c}`}
                  />
                ))}
                <input
                  type="color"
                  value={brushColor.slice(0, 7)}
                  onChange={(e) => onChangeBrushColor(e.target.value)}
                  className="w-6 h-6 rounded-md bg-transparent border border-slate-600 cursor-pointer p-0"
                  title="Custom Shape Border Color"
                  aria-label="Custom Shape Border Color"
                />
              </div>

              <div className="flex items-center gap-1">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold mr-0.5">Fill</span>
                {FILL_SWATCHES.slice(0, 6).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => onChangeShapeFill(f)}
                    className={`w-5 h-5 rounded-md border-2 flex items-center justify-center cursor-pointer transition-transform ${
                      shapeFill.toLowerCase() === f.toLowerCase()
                        ? 'border-indigo-400 scale-110 ring-1 ring-white/50'
                        : 'border-slate-600'
                    }`}
                    style={{ backgroundColor: f === 'transparent' ? '#0f172a' : f }}
                    title={f === 'transparent' ? 'No Fill (Transparent)' : `Fill ${f}`}
                    aria-label={f === 'transparent' ? 'No Fill' : `Fill ${f}`}
                  >
                    {f === 'transparent' && <Ban className="w-3 h-3 text-rose-400" />}
                  </button>
                ))}
                <input
                  type="color"
                  value={shapeFill === 'transparent' ? '#38bdf8' : shapeFill.slice(0, 7)}
                  onChange={(e) => onChangeShapeFill(e.target.value)}
                  className="w-6 h-6 rounded-md bg-transparent border border-slate-600 cursor-pointer p-0"
                  title="Custom Shape Fill Color"
                  aria-label="Custom Shape Fill Color"
                />
              </div>
            </>
          )}

          {/* ERASER SUB-CONTROLS: Type, Size & Slide-to-Confirm Clear Slide */}
          {isEraserTool && (
            <div className="flex flex-col gap-2 w-full">
              <div className="flex flex-wrap items-center justify-center gap-2">
                <div className="flex items-center gap-1 pr-2 border-r border-slate-700/80">
                  <button
                    type="button"
                    onClick={() => onSelectTool('eraser')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                      tool === 'eraser'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    Stroke Eraser
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectTool('object_eraser')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                      tool === 'object_eraser'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    Object Eraser
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectTool('area_eraser')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors flex items-center gap-1 ${
                      tool === 'area_eraser'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                    }`}
                    title="Draw a closed lasso loop (or figure-8 loop) to cut/erase enclosed strokes & shapes"
                  >
                    <Slash className="w-3 h-3" />
                    Area Eraser (Lasso)
                  </button>
                </div>

                {tool === 'area_eraser' ? (
                  <span className="text-[11px] text-rose-300 font-medium px-1">
                    Close a lasso loop (supports figure-8) to erase enclosed area; open paths cancel safely
                  </span>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Size</span>
                    {[12, 24, 40, 64].map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => onChangeEraserSize(sz)}
                        className={`px-2 h-6 rounded-md text-[10px] font-mono font-bold flex items-center justify-center cursor-pointer transition-colors ${
                          eraserSize === sz
                            ? 'bg-rose-500/25 text-rose-300 border border-rose-400/60'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                    <input
                      type="range"
                      min={8}
                      max={80}
                      value={eraserSize}
                      onChange={(e) => onChangeEraserSize(parseInt(e.target.value, 10))}
                      className="w-20 sm:w-24 accent-rose-500 cursor-pointer"
                      aria-label="Eraser size"
                    />
                    <span className="text-[11px] font-mono text-rose-300 w-8 text-right">{eraserSize}px</span>
                  </div>
                )}
              </div>

              {/* Slide-to-Confirm Clear Current Slide Control (requires full drag across track, zero click bypass) */}
              <div className="pt-1.5 border-t border-slate-800/90 flex items-center justify-center">
                <div
                  ref={clearTrackRef}
                  role="slider"
                  aria-label="Slide across to clear current slide"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(clearSlideProgress * 100)}
                  data-testid="clear-slide-confirm-slider"
                  onPointerMove={(e) => {
                    if (!isDraggingClear || clearDragPointerIdRef.current !== e.pointerId || !clearTrackRef.current) return;
                    const rect = clearTrackRef.current.getBoundingClientRect();
                    const knobWidth = 34;
                    const usableSpan = Math.max(40, rect.width - knobWidth - 8);
                    const rawRatio = (e.clientX - clearStartXRef.current) / usableSpan;
                    const clamped = Math.max(0, Math.min(1, rawRatio));
                    setClearSlideProgress(clamped);
                  }}
                  onPointerUp={(e) => {
                    if (!isDraggingClear || clearDragPointerIdRef.current !== e.pointerId) return;
                    try {
                      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
                    } catch {}
                    const completed = clearSlideProgress >= 0.92;
                    setIsDraggingClear(false);
                    clearDragPointerIdRef.current = null;
                    setClearSlideProgress(0);
                    if (completed) {
                      onClearCurrentSlide();
                    }
                  }}
                  onPointerCancel={(e) => {
                    if (clearDragPointerIdRef.current !== e.pointerId) return;
                    try {
                      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
                    } catch {}
                    setIsDraggingClear(false);
                    clearDragPointerIdRef.current = null;
                    setClearSlideProgress(0);
                  }}
                  className="relative w-full max-w-[300px] h-9 rounded-xl bg-slate-950/90 border border-rose-500/35 overflow-hidden select-none touch-none flex items-center px-1"
                >
                  <div
                    className="absolute inset-y-0 left-0 bg-rose-600/35 transition-none pointer-events-none"
                    style={{ width: `${Math.round(clearSlideProgress * 100)}%` }}
                  />
                  <span className="w-full text-center pl-6 text-[11px] font-semibold tracking-wide text-rose-200/90 pointer-events-none">
                    {clearSlideProgress >= 0.92 ? 'Release to Clear Slide!' : 'Slide to Clear Current Slide →'}
                  </span>
                  <button
                    type="button"
                    data-testid="clear-slide-drag-handle"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      clearDragPointerIdRef.current = e.pointerId;
                      clearStartXRef.current = e.clientX;
                      setIsDraggingClear(true);
                      setClearSlideProgress(0);
                      try {
                        e.currentTarget.parentElement?.setPointerCapture(e.pointerId);
                      } catch {}
                    }}
                    style={{
                      transform: `translateX(${clearSlideProgress * Math.max(40, (clearTrackRef.current?.clientWidth || 280) - 42)}px)`
                    }}
                    className={`relative z-10 w-8 h-7 rounded-lg flex items-center justify-center shadow-md cursor-grab active:cursor-grabbing ${
                      clearSlideProgress >= 0.92
                        ? 'bg-rose-500 text-white'
                        : 'bg-rose-600/90 hover:bg-rose-500 text-white'
                    } ${isDraggingClear ? '' : 'transition-transform duration-150'}`}
                    title="Drag all the way right to clear current slide"
                    aria-label="Drag handle to clear current slide"
                  >
                    {clearSlideProgress >= 0.88 ? (
                      <Trash2 className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronsRight className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. UNIFIED BOTTOM-CENTER DOCK FOR ALL SCREENS & PANEL BOARDS (No side rail obstruction) */}
      <nav
        aria-label="Whiteboard Primary Tools"
        className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 bg-slate-900/95 border border-slate-700/90 rounded-2xl px-2.5 py-1.5 flex items-center gap-1.5 shadow-2xl backdrop-blur-md max-w-[96vw] overflow-x-auto"
      >
        {/* Select Tool */}
        <div className="relative flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              onSelectTool('select');
              onSetSubToolbarOpen(false);
              setOpenPopover(null);
            }}
            className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              tool === 'select'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
            title="Select & Marquee Box"
            aria-label="Select Tool"
          >
            <MousePointer2 className="w-5 h-5" />
          </button>
          {tool === 'select' && (
            <button
              type="button"
              onClick={onToggleSelectionMode}
              className="px-1.5 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[10px] font-mono font-semibold text-sky-300 hover:bg-slate-700 cursor-pointer"
              title="Toggle Selection Mode (Touch vs Inside)"
            >
              {selectionMode === 'intersect' ? 'Touch' : 'Inside'}
            </button>
          )}
        </div>

        {/* Pan Canvas Tool */}
        <button
          type="button"
          onClick={() => {
            onSelectTool('pan');
            onSetSubToolbarOpen(false);
            setOpenPopover(null);
          }}
          className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
            tool === 'pan'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-300 hover:bg-slate-800 hover:text-white'
          }`}
          title="Pan Canvas"
          aria-label="Pan Tool"
        >
          <Hand className="w-5 h-5" />
        </button>

        <div className="w-px h-6 bg-slate-800 shrink-0 mx-0.5" />

        {/* Pen Tool */}
        <button
          type="button"
          onClick={() => {
            if (!isInkTool) {
              onSelectTool('pen');
              onSetSubToolbarOpen(true);
            } else {
              onSetSubToolbarOpen(!subToolbarOpen);
            }
            setOpenPopover(null);
          }}
          className={`w-10 h-10 shrink-0 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
            isInkTool
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-300 hover:bg-slate-800 hover:text-white'
          }`}
          title="Pen, Pencil, Marker, Highlighter & Formula Pen"
          aria-label="Pen Tool"
        >
          {tool === 'formula_pen' ? (
            <Sigma className="w-4 h-4" />
          ) : tool === 'highlighter' ? (
            <Highlighter className="w-4 h-4" />
          ) : tool === 'pencil' ? (
            <Pencil className="w-4 h-4" />
          ) : (
            <Pen className="w-4 h-4" />
          )}
          <span
            className="w-3.5 h-1 rounded-full border border-white/25"
            style={{ backgroundColor: brushColor }}
          />
        </button>

        {/* Eraser Tool */}
        <button
          type="button"
          onClick={() => {
            if (!isEraserTool) {
              onSelectTool('eraser');
              onSetSubToolbarOpen(true);
            } else {
              onSetSubToolbarOpen(!subToolbarOpen);
            }
            setOpenPopover(null);
          }}
          className={`w-10 h-10 shrink-0 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
            isEraserTool
              ? 'bg-rose-600 text-white shadow-sm'
              : 'text-slate-300 hover:bg-slate-800 hover:text-white'
          }`}
          title={tool === 'area_eraser' ? 'Area Eraser (Single Ray)' : `Eraser (${eraserSize}px)`}
          aria-label="Eraser Tool"
        >
          {tool === 'area_eraser' ? (
            <Slash className="w-4 h-4" />
          ) : (
            <Eraser className="w-4 h-4" />
          )}
          <span className="text-[9px] font-mono leading-none opacity-85">
            {tool === 'area_eraser' ? 'RAY' : eraserSize}
          </span>
        </button>

        {/* Shapes & Math Tools */}
        <button
          type="button"
          onClick={() => {
            if (!isShapeTool) {
              onSelectTool('shape');
              if (shapeType === 'text') onSelectShape('rect');
              onSetSubToolbarOpen(true);
            } else {
              onSetSubToolbarOpen(!subToolbarOpen);
            }
            setOpenPopover(null);
          }}
          className={`w-10 h-10 shrink-0 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
            isShapeTool
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-300 hover:bg-slate-800 hover:text-white'
          }`}
          title="Shapes & Math Geometry Instruments"
          aria-label="Shapes Tool"
        >
          <Square className="w-4 h-4" />
          <span className="text-[9px] font-mono leading-none opacity-85">{brushSize}px</span>
        </button>

        {/* Text Tool */}
        <button
          type="button"
          onClick={() => {
            onSelectTool('shape');
            onSelectShape('text');
            onSetSubToolbarOpen(false);
            setOpenPopover(null);
          }}
          className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
            tool === 'shape' && shapeType === 'text'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-300 hover:bg-slate-800 hover:text-white'
          }`}
          title="Insert Text"
          aria-label="Insert Text Tool"
        >
          <Type className="w-5 h-5" />
        </button>

        <div className="w-px h-6 bg-slate-800 shrink-0 mx-0.5" />

        {/* Magic Pen */}
        <button
          type="button"
          onClick={() => {
            onSetSubToolbarOpen(false);
            setOpenPopover(null);
            onOpenMagicPen();
          }}
          className="w-10 h-10 shrink-0 rounded-xl bg-indigo-500/20 hover:bg-indigo-600 text-sky-300 hover:text-white border border-indigo-500/30 flex items-center justify-center transition-colors cursor-pointer"
          title="Magic Pen — AI Vector Drawing"
          aria-label="Magic Pen Tool"
        >
          <Sparkles className="w-5 h-5" />
        </button>
      </nav>
    </div>
  );
};

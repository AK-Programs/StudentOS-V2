import React, { useState } from 'react';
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
  ChevronRight,
  ChevronLeft,
  Star,
  Pentagon,
  Hexagon,
  Pencil,
  Ban
} from 'lucide-react';

export type WhiteboardToolType =
  | 'pen'
  | 'pencil'
  | 'marker'
  | 'highlighter'
  | 'eraser'
  | 'object_eraser'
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
  onSelectTool: (t: WhiteboardToolType) => void;
  onSelectShape: (s: WhiteboardShapeType) => void;
  onToggleSelectionMode: () => void;
  onChangeBrushColor: (c: string) => void;
  onChangeBrushSize: (size: number) => void;
  onChangeShapeFill: (fill: string) => void;
  onChangeEraserSize: (size: number) => void;
  onOpenMagicPen: () => void;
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

const PEN_TYPES: Array<{ id: 'pen' | 'pencil' | 'marker' | 'highlighter' | 'formula_pen'; label: string; short: string }> = [
  { id: 'pen', label: 'Academic Ink Pen', short: 'Pen' },
  { id: 'pencil', label: 'Graphite Pencil', short: 'Pencil' },
  { id: 'marker', label: 'Dry-Erase Marker', short: 'Marker' },
  { id: 'highlighter', label: 'Text Highlighter', short: 'Highlighter' },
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
  onSelectTool,
  onSelectShape,
  onToggleSelectionMode,
  onChangeBrushColor,
  onChangeBrushSize,
  onChangeShapeFill,
  onChangeEraserSize,
  onOpenMagicPen
}) => {
  const [openPopover, setOpenPopover] = useState<'shapes_more' | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  const isInkTool =
    tool === 'pen' ||
    tool === 'pencil' ||
    tool === 'marker' ||
    tool === 'highlighter' ||
    tool === 'formula_pen';
  const isEraserTool = tool === 'eraser' || tool === 'object_eraser';
  const isShapeTool = tool === 'shape' && shapeType !== 'text';

  return (
    <>
      {/* Desktop & Tablet Left Studio Rail */}
      <aside
        className={`hidden md:flex flex-col justify-between bg-slate-900 border-r border-slate-800 py-3 px-2 shrink-0 z-20 transition-all ${
          collapsed ? 'w-14' : 'w-[68px]'
        }`}
      >
        <div className="flex flex-col items-center gap-1.5">
          {/* Select Tool */}
          <div className="relative w-full flex flex-col items-center gap-1">
            <button
              type="button"
              onClick={() => {
                onSelectTool('select');
                setOpenPopover(null);
              }}
              className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                tool === 'select'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
              title="Select & Marquee Box"
            >
              <MousePointer2 className="w-5 h-5" />
            </button>
            {tool === 'select' && (
              <button
                type="button"
                onClick={onToggleSelectionMode}
                className="px-1.5 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[10px] font-mono font-semibold text-sky-300 hover:bg-slate-700 cursor-pointer"
                title="Toggle Marquee Selection Mode (Touch vs Inside)"
              >
                {selectionMode === 'intersect' ? 'Touch' : 'Inside'}
              </button>
            )}
          </div>

          {/* Pan Tool */}
          <button
            type="button"
            onClick={() => {
              onSelectTool('pan');
              setOpenPopover(null);
            }}
            className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              tool === 'pan'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
            title="Pan Canvas"
          >
            <Hand className="w-5 h-5" />
          </button>

          <div className="w-8 h-px bg-slate-800 my-0.5" />

          {/* Pen Tool */}
          <button
            type="button"
            onClick={() => {
              if (!isInkTool) onSelectTool('pen');
              setOpenPopover(null);
            }}
            className={`w-11 h-11 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
              isInkTool
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
            title="Pen, Pencil, Marker, Highlighter & Formula Pen"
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
              className="w-4 h-1 rounded-full border border-white/25"
              style={{ backgroundColor: brushColor }}
            />
          </button>

          {/* Eraser Tool */}
          <button
            type="button"
            onClick={() => {
              if (!isEraserTool) onSelectTool('eraser');
              setOpenPopover(null);
            }}
            className={`w-11 h-11 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
              isEraserTool
                ? 'bg-rose-600 text-white shadow-sm'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
            title={`Eraser (${eraserSize}px)`}
          >
            <Eraser className="w-4 h-4" />
            <span className="text-[9px] font-mono leading-none opacity-85">{eraserSize}</span>
          </button>

          {/* Shapes & Math Tools */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                if (!isShapeTool) {
                  onSelectTool('shape');
                  if (shapeType === 'text') onSelectShape('rect');
                }
                setOpenPopover(null);
              }}
              className={`w-11 h-11 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                isShapeTool
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
              title="Shapes & Math Geometry Instruments"
            >
              <Square className="w-4 h-4" />
              <span className="text-[9px] font-mono leading-none opacity-85">{brushSize}px</span>
            </button>
          </div>

          {/* Text Tool */}
          <button
            type="button"
            onClick={() => {
              onSelectTool('shape');
              onSelectShape('text');
              setOpenPopover(null);
            }}
            className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              tool === 'shape' && shapeType === 'text'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
            title="Insert Text"
          >
            <Type className="w-5 h-5" />
          </button>

          <div className="w-8 h-px bg-slate-800 my-0.5" />

          {/* Magic Pen */}
          <button
            type="button"
            onClick={() => {
              setOpenPopover(null);
              onOpenMagicPen();
            }}
            className="w-11 h-11 rounded-xl bg-indigo-500/15 hover:bg-indigo-600 text-sky-300 hover:text-white border border-indigo-500/30 flex items-center justify-center transition-colors cursor-pointer"
            title="Magic Pen — AI Vector Drawing"
          >
            <Sparkles className="w-5 h-5" />
          </button>
        </div>

        {/* Bottom: Collapse Toggle */}
        <div className="flex flex-col items-center gap-2 pt-2 border-t border-slate-800">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="w-9 h-8 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white flex items-center justify-center cursor-pointer"
            title={collapsed ? 'Expand Rail' : 'Compact Rail'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>
      </aside>

      {/* VISIBLE DIRECTLY ON-TOOL CONTROLS BAR (No hidden menu required!) */}
      {(isInkTool || isShapeTool || isEraserTool) && (
        <div
          data-testid="active-tool-controls"
          className="fixed top-[58px] left-2 md:left-[78px] z-30 max-w-[calc(100vw-16px)] md:max-w-[calc(100vw-96px)] bg-slate-900/95 border border-slate-700/90 rounded-xl px-2.5 py-1.5 shadow-xl backdrop-blur-md flex flex-wrap items-center gap-2 text-xs text-slate-200"
        >
          {/* PEN CONTROLS: Type, Size, Color */}
          {isInkTool && (
            <>
              <div className="flex items-center gap-1 pr-2 border-r border-slate-700">
                {PEN_TYPES.map((pt) => (
                  <button
                    key={pt.id}
                    type="button"
                    onClick={() => onSelectTool(pt.id)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                      tool === pt.id
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700 hover:text-white'
                    }`}
                    title={pt.label}
                  >
                    {pt.short}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 pr-2 border-r border-slate-700">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Size</span>
                {[2, 4, 8, 14].map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => onChangeBrushSize(sz)}
                    className={`w-6 h-6 rounded-md text-[10px] font-mono font-bold flex items-center justify-center cursor-pointer ${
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
                  className="w-20 accent-indigo-500 cursor-pointer"
                  aria-label="Pen stroke size"
                />
                <span className="text-[11px] font-mono text-sky-300 w-8 text-right">{brushSize}px</span>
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

          {/* SHAPE CONTROLS: Type, Size, Color, Fill */}
          {isShapeTool && (
            <>
              <div className="relative flex items-center gap-1 pr-2 border-r border-slate-700">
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
                        ? 'bg-indigo-600 text-white'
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
                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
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
                  <div className="absolute left-0 top-full mt-2 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-3 w-64 z-50 max-h-[65vh] overflow-y-auto">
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
                          className={`flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-left cursor-pointer ${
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
                          className={`flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-left cursor-pointer ${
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

              <div className="flex items-center gap-1.5 pr-2 border-r border-slate-700">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Size</span>
                <input
                  type="range"
                  min={1}
                  max={20}
                  value={brushSize}
                  onChange={(e) => onChangeBrushSize(parseInt(e.target.value, 10))}
                  className="w-20 accent-indigo-500 cursor-pointer"
                  aria-label="Shape border size"
                />
                <span className="text-[11px] font-mono text-sky-300 w-8 text-right">{brushSize}px</span>
              </div>

              <div className="flex items-center gap-1 pr-2 border-r border-slate-700">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold mr-0.5">Color</span>
                {SWATCHES.slice(0, 6).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onChangeBrushColor(c)}
                    className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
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
                    className={`w-5 h-5 rounded-md border-2 flex items-center justify-center cursor-pointer ${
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

          {/* ERASER CONTROLS: Type & Size */}
          {isEraserTool && (
            <>
              <div className="flex items-center gap-1 pr-2 border-r border-slate-700">
                <button
                  type="button"
                  onClick={() => onSelectTool('eraser')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    tool === 'eraser'
                      ? 'bg-rose-600 text-white'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  Stroke Eraser
                </button>
                <button
                  type="button"
                  onClick={() => onSelectTool('object_eraser')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    tool === 'object_eraser'
                      ? 'bg-rose-600 text-white'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  Object Eraser
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Size</span>
                {[12, 24, 40, 64].map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => onChangeEraserSize(sz)}
                    className={`px-2 h-6 rounded-md text-[10px] font-mono font-bold flex items-center justify-center cursor-pointer ${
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
                  className="w-24 accent-rose-500 cursor-pointer"
                  aria-label="Eraser size"
                />
                <span className="text-[11px] font-mono text-rose-300 w-9 text-right">{eraserSize}px</span>
              </div>
            </>
          )}
        </div>
      )}

      {/* Mobile Compact Bottom Dock */}
      <nav className="md:hidden fixed bottom-2 left-1/2 -translate-x-1/2 z-30 bg-slate-900/95 border border-slate-700 rounded-2xl px-2 py-1.5 flex items-center gap-1 shadow-2xl max-w-[96vw] overflow-x-auto backdrop-blur-md">
        <button
          type="button"
          onClick={() => onSelectTool('select')}
          className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center ${
            tool === 'select' ? 'bg-indigo-600 text-white' : 'text-slate-300'
          }`}
          title="Select"
        >
          <MousePointer2 className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => onSelectTool('pan')}
          className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center ${
            tool === 'pan' ? 'bg-indigo-600 text-white' : 'text-slate-300'
          }`}
          title="Pan"
        >
          <Hand className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => {
            if (!isInkTool) onSelectTool('pen');
          }}
          className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center ${
            isInkTool ? 'bg-indigo-600 text-white' : 'text-slate-300'
          }`}
          title="Pen"
        >
          <Pen className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => {
            if (!isEraserTool) onSelectTool('eraser');
          }}
          className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center ${
            isEraserTool ? 'bg-rose-600 text-white' : 'text-slate-300'
          }`}
          title="Eraser"
        >
          <Eraser className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => {
            onSelectTool('shape');
            if (shapeType === 'text') onSelectShape('rect');
          }}
          className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center ${
            isShapeTool ? 'bg-indigo-600 text-white' : 'text-slate-300'
          }`}
          title="Shape"
        >
          <Square className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => {
            onSelectTool('shape');
            onSelectShape('text');
          }}
          className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center ${
            tool === 'shape' && shapeType === 'text' ? 'bg-indigo-600 text-white' : 'text-slate-300'
          }`}
          title="Text"
        >
          <Type className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={onOpenMagicPen}
          className="w-10 h-10 shrink-0 rounded-xl bg-indigo-500/20 text-sky-300 flex items-center justify-center"
          title="Magic Pen"
        >
          <Sparkles className="w-5 h-5" />
        </button>
      </nav>
    </>
  );
};

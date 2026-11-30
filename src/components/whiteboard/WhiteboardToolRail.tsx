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
  Wand2,
  Compass,
  Ruler,
  ChevronRight,
  ChevronLeft,
  Star,
  Pentagon,
  Hexagon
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
  onSelectTool: (t: WhiteboardToolType) => void;
  onSelectShape: (s: WhiteboardShapeType) => void;
  onToggleSelectionMode: () => void;
  onChangeBrushColor: (c: string) => void;
  onChangeBrushSize: (size: number) => void;
  onOpenMagicPen: () => void;
  onOpenAiDiagram: () => void;
}

const SWATCHES = [
  '#ffffff',
  '#ef4444',
  '#38bdf8',
  '#10b981',
  '#f59e0b',
  '#a855f7',
  '#f97316',
  '#0f172a'
];

const GEOMETRY_SHAPES: Array<{ id: WhiteboardShapeType; label: string; icon: React.ReactNode }> = [
  { id: 'line', label: 'Line', icon: <Minus className="w-4 h-4" /> },
  { id: 'arrow', label: 'Arrow', icon: <ArrowUpRight className="w-4 h-4" /> },
  { id: 'rect', label: 'Rectangle', icon: <Square className="w-4 h-4" /> },
  { id: 'square', label: 'Square', icon: <Square className="w-3.5 h-3.5" /> },
  { id: 'circle', label: 'Circle', icon: <Circle className="w-4 h-4" /> },
  { id: 'ellipse', label: 'Ellipse', icon: <Circle className="w-4 h-3" /> },
  { id: 'triangle', label: 'Triangle', icon: <Triangle className="w-4 h-4" /> },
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
  onSelectTool,
  onSelectShape,
  onToggleSelectionMode,
  onChangeBrushColor,
  onChangeBrushSize,
  onOpenMagicPen,
  onOpenAiDiagram
}) => {
  const [openPopover, setOpenPopover] = useState<'pens' | 'shapes' | 'eraser' | 'style' | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  const isInkTool = tool === 'pen' || tool === 'pencil' || tool === 'marker' || tool === 'highlighter' || tool === 'formula_pen';
  const isEraserTool = tool === 'eraser' || tool === 'object_eraser';

  const closeAllPopovers = () => setOpenPopover(null);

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
                closeAllPopovers();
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
              closeAllPopovers();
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

          {/* Pens Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                if (!isInkTool) onSelectTool('pen');
                setOpenPopover((prev) => (prev === 'pens' ? null : 'pens'));
              }}
              className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                isInkTool
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
              title="Pens, Highlighter & Formula Pen"
            >
              {tool === 'formula_pen' ? (
                <Sigma className="w-5 h-5" />
              ) : tool === 'highlighter' ? (
                <Highlighter className="w-5 h-5" />
              ) : (
                <Pen className="w-5 h-5" />
              )}
            </button>

            {openPopover === 'pens' && (
              <div className="absolute left-full top-0 ml-2.5 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-2 w-48 z-50 flex flex-col gap-1">
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Writing Instruments
                </div>
                {[
                  { id: 'pen' as const, label: 'Academic Ink Pen' },
                  { id: 'pencil' as const, label: 'Graphite Pencil' },
                  { id: 'marker' as const, label: 'Dry-Erase Marker' },
                  { id: 'highlighter' as const, label: 'Text Highlighter' },
                  { id: 'formula_pen' as const, label: 'Formula Pen (AI OCR)' }
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectTool(item.id);
                      closeAllPopovers();
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-medium text-left transition-colors cursor-pointer ${
                      tool === item.id
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Eraser Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                if (!isEraserTool) onSelectTool('eraser');
                setOpenPopover((prev) => (prev === 'eraser' ? null : 'eraser'));
              }}
              className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                isEraserTool
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
              title="Eraser (Stroke / Object)"
            >
              <Eraser className="w-5 h-5" />
            </button>

            {openPopover === 'eraser' && (
              <div className="absolute left-full top-0 ml-2.5 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-2 w-44 z-50 flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onSelectTool('eraser');
                    closeAllPopovers();
                  }}
                  className={`px-3 py-2 rounded-xl text-xs font-medium text-left cursor-pointer ${
                    tool === 'eraser'
                      ? 'bg-rose-600/20 text-rose-300'
                      : 'text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  Stroke Eraser
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSelectTool('object_eraser');
                    closeAllPopovers();
                  }}
                  className={`px-3 py-2 rounded-xl text-xs font-medium text-left cursor-pointer ${
                    tool === 'object_eraser'
                      ? 'bg-rose-600/20 text-rose-300'
                      : 'text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  Object Eraser
                </button>
              </div>
            )}
          </div>

          {/* Vector Shapes & Math Tools Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                if (tool !== 'shape' || shapeType === 'text') {
                  onSelectTool('shape');
                }
                setOpenPopover((prev) => (prev === 'shapes' ? null : 'shapes'));
              }}
              className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                tool === 'shape' && shapeType !== 'text'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
              title="Shapes & Math Geometry Instruments"
            >
              <Square className="w-5 h-5" />
            </button>

            {openPopover === 'shapes' && (
              <div className="absolute left-full top-0 ml-2.5 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-3 w-64 z-50 max-h-[75vh] overflow-y-auto">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Vector Shapes
                </div>
                <div className="grid grid-cols-2 gap-1 mb-3">
                  {GEOMETRY_SHAPES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectTool('shape');
                        onSelectShape(item.id);
                        closeAllPopovers();
                      }}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-left cursor-pointer ${
                        tool === 'shape' && shapeType === item.id
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-200 hover:bg-slate-800'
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
                        closeAllPopovers();
                      }}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-left cursor-pointer ${
                        tool === 'shape' && shapeType === item.id
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-200 hover:bg-slate-800'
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

          {/* Text Tool */}
          <button
            type="button"
            onClick={() => {
              onSelectTool('shape');
              onSelectShape('text');
              closeAllPopovers();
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
              closeAllPopovers();
              onOpenMagicPen();
            }}
            className="w-11 h-11 rounded-xl bg-indigo-500/15 hover:bg-indigo-600 text-sky-300 hover:text-white border border-indigo-500/30 flex items-center justify-center transition-colors cursor-pointer"
            title="Magic Pen — AI Vector Drawing"
          >
            <Sparkles className="w-5 h-5" />
          </button>

          {/* AI Diagram / Mermaid / SVG Generator */}
          <button
            type="button"
            onClick={() => {
              closeAllPopovers();
              onOpenAiDiagram();
            }}
            className="w-11 h-11 rounded-xl bg-sky-500/15 hover:bg-sky-600 text-sky-300 hover:text-white border border-sky-500/30 flex items-center justify-center transition-colors cursor-pointer"
            title="AI Diagram & Flowchart Generator"
          >
            <Wand2 className="w-5 h-5" />
          </button>
        </div>

        {/* Bottom: Ink Color & Stroke Size Popover + Collapse Toggle */}
        <div className="flex flex-col items-center gap-2 pt-2 border-t border-slate-800">
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenPopover((prev) => (prev === 'style' ? null : 'style'))}
              className="w-11 h-11 rounded-xl bg-slate-950 border border-slate-700 hover:border-indigo-400 flex flex-col items-center justify-center gap-1 cursor-pointer"
              title={`Stroke Color & Thickness (${brushSize}px)`}
            >
              <span
                className="w-5 h-5 rounded-full border border-white/30"
                style={{ backgroundColor: brushColor }}
              />
              <span className="text-[9px] font-mono text-slate-300 leading-none">{brushSize}px</span>
            </button>

            {openPopover === 'style' && (
              <div className="absolute left-full bottom-0 ml-2.5 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-3 w-56 z-50 space-y-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Ink Color
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {SWATCHES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => onChangeBrushColor(c)}
                      className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                        brushColor === c ? 'border-indigo-400 scale-110' : 'border-slate-600'
                      }`}
                      style={{ backgroundColor: c }}
                      title={c}
                    />
                  ))}
                  <input
                    type="color"
                    value={brushColor.slice(0, 7)}
                    onChange={(e) => onChangeBrushColor(e.target.value)}
                    className="w-7 h-7 rounded-full bg-transparent border-0 cursor-pointer"
                    title="Custom Ink Color"
                  />
                </div>

                <div className="pt-2 border-t border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span>Stroke Size</span>
                    <span className="font-mono font-semibold text-sky-300">{brushSize} px</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="24"
                    value={brushSize}
                    onChange={(e) => onChangeBrushSize(parseInt(e.target.value, 10))}
                    className="w-full accent-indigo-500 cursor-pointer"
                  />
                </div>
              </div>
            )}
          </div>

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
          onClick={() => onSelectTool('pen')}
          className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center ${
            tool === 'pen' ? 'bg-indigo-600 text-white' : 'text-slate-300'
          }`}
          title="Pen"
        >
          <Pen className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => onSelectTool('formula_pen')}
          className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center ${
            tool === 'formula_pen' ? 'bg-indigo-600 text-white' : 'text-slate-300'
          }`}
          title="Formula Pen"
        >
          <Sigma className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => onSelectTool('eraser')}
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
            onSelectShape('rect');
          }}
          className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center ${
            tool === 'shape' && shapeType !== 'text' ? 'bg-indigo-600 text-white' : 'text-slate-300'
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
        <button
          type="button"
          onClick={onOpenAiDiagram}
          className="w-10 h-10 shrink-0 rounded-xl bg-sky-500/20 text-sky-300 flex items-center justify-center"
          title="AI Diagram"
        >
          <Wand2 className="w-5 h-5" />
        </button>
      </nav>
    </>
  );
};

import React from 'react';
import {
  MessageSquare,
  Play,
  Pause,
  GitBranch,
  FileText,
  Box,
  Rotate3d,
  RotateCcw,
  ArrowUp,
  ArrowDown,
  Layers,
  Lock,
  Unlock,
  Type,
  Copy,
  Trash2,
  Sliders,
  Plus,
  ChevronRight,
  ChevronDown,
  Edit3
} from 'lucide-react';
import { ShapeObj, LineObj } from '../Whiteboard2';
import { SelectionActionTab } from './SelectionAIModal';
import type {
  MindMapNodeShape,
  MindMapPaletteId,
  MindMapLayoutDirection,
  MindMapConnectorStyle
} from '../../lib/whiteboardMindMapLayout';

interface WhiteboardSelectionBarProps {
  selectedIds: { id: string; type: 'shape' | 'line' }[];
  shapes: ShapeObj[];
  lines: LineObj[];
  isRunningAI: boolean;
  onOpenSelectionAI: (tab: SelectionActionTab) => void;
  onUpdate3DModel: (
    patch: Partial<Pick<ShapeObj, 'rotX' | 'rotY' | 'zoom3D' | 'explode3D' | 'showLabels3D'>>
  ) => void;
  onOpenOrbit3DStudio: (shape: ShapeObj) => void;
  onToggleAnimationPlayback: (shapeId: string) => void;
  onModifyColor: (color: string) => void;
  onModifyFill: (color: string) => void;
  onModifyThickness: (size: number) => void;
  onModifyLayer: (order: 'front' | 'back') => void;
  onGroup: () => void;
  onUngroup: () => void;
  onToggleLock: () => void;
  onEditLabel: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onMindMapAddChild?: (shapeId: string) => void;
  onMindMapAddSibling?: (shapeId: string) => void;
  onMindMapToggleCollapse?: (shapeId: string) => void;
  onMindMapChangeNodeShape?: (shapeId: string, nodeShape: MindMapNodeShape) => void;
  onMindMapUpdateMapSettings?: (
    mapId: string,
    patch: {
      paletteId?: MindMapPaletteId;
      layoutDirection?: MindMapLayoutDirection;
      connectorStyle?: MindMapConnectorStyle;
    }
  ) => void;
  onMindMapEditNode?: (shape: ShapeObj) => void;
}

export const WhiteboardSelectionBar: React.FC<WhiteboardSelectionBarProps> = ({
  selectedIds,
  shapes,
  lines,
  isRunningAI,
  onOpenSelectionAI,
  onUpdate3DModel,
  onOpenOrbit3DStudio,
  onToggleAnimationPlayback,
  onModifyColor,
  onModifyFill,
  onModifyThickness,
  onModifyLayer,
  onGroup,
  onUngroup,
  onToggleLock,
  onEditLabel,
  onDuplicate,
  onDelete,
  onMindMapAddChild,
  onMindMapAddSibling,
  onMindMapToggleCollapse,
  onMindMapChangeNodeShape,
  onMindMapUpdateMapSettings,
  onMindMapEditNode
}) => {
  if (selectedIds.length === 0) return null;

  const primarySel = selectedIds[0];
  const primaryShape =
    primarySel.type === 'shape' ? shapes.find((s) => s.id === primarySel.id) : undefined;
  const primaryLine =
    primarySel.type === 'line' ? lines.find((l) => l.id === primarySel.id) : undefined;

  const hasShapeSelected = selectedIds.some((s) => s.type === 'shape');
  const hasGroup = selectedIds.some((sel) => {
    const sh = shapes.find((s) => s.id === sel.id);
    const ln = lines.find((l) => l.id === sel.id);
    return Boolean(sh?.groupId || ln?.groupId);
  });

  const anyLocked = selectedIds.some((sel) => {
    const sh = shapes.find((s) => s.id === sel.id);
    const ln = lines.find((l) => l.id === sel.id);
    return Boolean(sh?.isLocked || ln?.isLocked);
  });

  const currentThickness =
    primaryShape?.strokeWidth ?? primaryLine?.brushSize ?? 3;

  return (
    <div className="fixed bottom-[72px] sm:bottom-[78px] left-1/2 -translate-x-1/2 z-50 max-w-[96vw] bg-slate-900/95 border border-slate-700 rounded-2xl px-3 py-2 shadow-2xl backdrop-blur-md flex flex-wrap items-center justify-center gap-2 pointer-events-auto">
      {/* Selection Badge */}
      <span className="px-2 py-1 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-[11px] font-semibold text-indigo-200 font-mono">
        {selectedIds.length > 1 ? `${selectedIds.length} Selected` : primaryShape?.type || 'Stroke'}
      </span>

      {/* Contextual Selection AI Actions */}
      <div className="flex flex-wrap items-center gap-1 border-l border-slate-800 pl-2">
        <button
          type="button"
          disabled={isRunningAI}
          onClick={() => onOpenSelectionAI('ask')}
          className="h-9 px-2.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600 text-indigo-200 hover:text-white border border-indigo-500/30 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
          title="Ask questions about the selected drawing"
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Ask to Drawing</span>
        </button>

        <button
          type="button"
          disabled={isRunningAI}
          onClick={() => onOpenSelectionAI('animate')}
          className="h-9 px-2.5 rounded-xl bg-sky-500/15 hover:bg-sky-600 text-sky-200 hover:text-white border border-sky-500/30 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
          title="Turn selected drawing into an animated visual"
        >
          <Play className="w-3.5 h-3.5" />
          <span>Animate Drawing</span>
        </button>

        <button
          type="button"
          disabled={isRunningAI}
          onClick={() => onOpenSelectionAI('mindmap')}
          className="h-9 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
          title="Convert selected drawing into an editable Mind Map"
        >
          <GitBranch className="w-3.5 h-3.5" />
          <span>Convert to Mind Map</span>
        </button>

        <button
          type="button"
          disabled={isRunningAI}
          onClick={() => onOpenSelectionAI('3d')}
          className="h-9 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
          title="Convert selected drawing into an interactive 3D WebGL model"
        >
          <Rotate3d className="w-3.5 h-3.5" />
          <span>Convert to 3D</span>
        </button>

        <button
          type="button"
          disabled={isRunningAI}
          onClick={() => onOpenSelectionAI('notes')}
          className="h-9 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
          title="Convert selected drawing into structured study notes"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Convert to Notes</span>
        </button>
      </div>

      {/* Mind Map Node & Map Controls */}
      {primaryShape?.mindMapMeta?.role === 'node' && (
        <div className="flex flex-wrap items-center gap-1.5 border-l border-slate-800 pl-2 text-xs">
          {onMindMapAddChild && (
            <button
              type="button"
              onClick={() => onMindMapAddChild(primaryShape.id)}
              className="h-8 px-2 rounded-lg bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/30 font-semibold flex items-center gap-1 cursor-pointer"
              title="Add child branch node"
            >
              <Plus className="w-3 h-3" /> Child
            </button>
          )}
          {onMindMapAddSibling && primaryShape.mindMapMeta.parentId && (
            <button
              type="button"
              onClick={() => onMindMapAddSibling(primaryShape.id)}
              className="h-8 px-2 rounded-lg bg-sky-600/20 hover:bg-sky-600 text-sky-300 hover:text-white border border-sky-500/30 font-semibold flex items-center gap-1 cursor-pointer"
              title="Add sibling node"
            >
              <Plus className="w-3 h-3" /> Sibling
            </button>
          )}
          {onMindMapToggleCollapse && (
            <button
              type="button"
              onClick={() => onMindMapToggleCollapse(primaryShape.id)}
              className="h-8 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold flex items-center gap-1 cursor-pointer"
              title={primaryShape.mindMapMeta.collapsed ? 'Expand sub-branches' : 'Collapse sub-branches'}
            >
              {primaryShape.mindMapMeta.collapsed ? (
                <ChevronRight className="w-3 h-3 text-amber-300" />
              ) : (
                <ChevronDown className="w-3 h-3 text-sky-300" />
              )}
              <span>{primaryShape.mindMapMeta.collapsed ? 'Expand' : 'Collapse'}</span>
            </button>
          )}
          {onMindMapChangeNodeShape && (
            <select
              value={primaryShape.mindMapMeta.nodeShape || 'rounded'}
              onChange={(e) =>
                onMindMapChangeNodeShape(primaryShape.id, e.target.value as MindMapNodeShape)
              }
              className="h-8 px-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 text-[11px] font-medium cursor-pointer"
              title="Node Shape"
            >
              <option value="rounded">Rounded</option>
              <option value="capsule">Capsule</option>
              <option value="ellipse">Ellipse</option>
              <option value="circle">Circle</option>
              <option value="diamond">Diamond</option>
              <option value="hexagon">Hexagon</option>
              <option value="cloud">Cloud</option>
              <option value="document">Document</option>
              <option value="bracket">Bracket</option>
            </select>
          )}
          {onMindMapUpdateMapSettings && (
            <>
              <select
                value={primaryShape.mindMapMeta.layoutDirection || 'balanced'}
                onChange={(e) =>
                  onMindMapUpdateMapSettings(primaryShape.mindMapMeta!.mapId, {
                    layoutDirection: e.target.value as MindMapLayoutDirection
                  })
                }
                className="h-8 px-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 text-[11px] font-medium cursor-pointer"
                title="Mind Map Layout"
              >
                <option value="balanced">Balanced</option>
                <option value="radial">Radial</option>
                <option value="ltr">Left → Right</option>
                <option value="rtl">Right → Left</option>
                <option value="ttb">Top → Bottom</option>
                <option value="btt">Bottom → Top</option>
              </select>
              <select
                value={primaryShape.mindMapMeta.connectorStyle || 'organic'}
                onChange={(e) =>
                  onMindMapUpdateMapSettings(primaryShape.mindMapMeta!.mapId, {
                    connectorStyle: e.target.value as MindMapConnectorStyle
                  })
                }
                className="h-8 px-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 text-[11px] font-medium cursor-pointer"
                title="Connector Style"
              >
                <option value="organic">Organic Curve</option>
                <option value="bezier">Bezier</option>
                <option value="elbow">Elbow</option>
                <option value="straight">Straight</option>
                <option value="arrow">Directed Arrow</option>
                <option value="relationship">Dashed Link</option>
              </select>
              <select
                value={primaryShape.mindMapMeta.paletteId || 'vibrant'}
                onChange={(e) =>
                  onMindMapUpdateMapSettings(primaryShape.mindMapMeta!.mapId, {
                    paletteId: e.target.value as MindMapPaletteId
                  })
                }
                className="h-8 px-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 text-[11px] font-medium cursor-pointer"
                title="Color Palette"
              >
                <option value="vibrant">Vibrant</option>
                <option value="pastel">Pastel</option>
                <option value="professional">Professional</option>
                <option value="dark_neon">Dark Neon</option>
                <option value="nature">Nature</option>
              </select>
            </>
          )}
          {onMindMapEditNode && (
            <button
              type="button"
              onClick={() => onMindMapEditNode(primaryShape)}
              className="h-8 px-2 rounded-lg bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white border border-indigo-500/30 font-semibold flex items-center gap-1 cursor-pointer"
              title="Edit node title, icon, description, notes & reference link"
            >
              <Edit3 className="w-3 h-3" /> Edit Node
            </button>
          )}
        </div>
      )}

      {/* Play/Pause Animated SVG */}
      {primaryShape?.isAnimated && primaryShape.animationSvg && (
        <div className="flex items-center border-l border-slate-800 pl-2">
          <button
            type="button"
            onClick={() => onToggleAnimationPlayback(primaryShape.id)}
            className="h-9 px-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            {primaryShape.isPlaying !== false ? (
              <>
                <Pause className="w-3.5 h-3.5" /> Pause
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" /> Play
              </>
            )}
          </button>
        </div>
      )}

      {/* 3D Educational Model Controls (no animate-pulse) */}
      {primaryShape?.type === 'model_3d' && primaryShape.scene3D && (
        <div className="flex flex-wrap items-center gap-2 border-l border-slate-800 pl-2">
          <button
            type="button"
            onClick={() => onOpenOrbit3DStudio(primaryShape)}
            className="h-9 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Open Interactive Three.js WebGL 3D Studio"
          >
            <Rotate3d className="w-4 h-4 text-sky-300" />
            <span>Orbit 3D Studio</span>
          </button>

          <label className="hidden lg:flex items-center gap-1.5 text-[11px] text-slate-300 font-mono">
            <Box className="w-3.5 h-3.5 text-sky-400" />
            <span>Pitch {Math.round(primaryShape.rotX ?? 22)}°</span>
            <input
              type="range"
              min="-75"
              max="75"
              value={primaryShape.rotX ?? 22}
              onChange={(e) => onUpdate3DModel({ rotX: parseInt(e.target.value, 10) })}
              className="w-14 accent-sky-400 cursor-pointer"
            />
          </label>

          <label className="hidden lg:flex items-center gap-1.5 text-[11px] text-slate-300 font-mono">
            <span>Yaw {Math.round(primaryShape.rotY ?? -32)}°</span>
            <input
              type="range"
              min="-180"
              max="180"
              value={primaryShape.rotY ?? -32}
              onChange={(e) => onUpdate3DModel({ rotY: parseInt(e.target.value, 10) })}
              className="w-16 accent-sky-400 cursor-pointer"
            />
          </label>

          <label className="hidden xl:flex items-center gap-1.5 text-[11px] text-slate-300 font-mono">
            <span>Explode {Math.round((primaryShape.explode3D ?? 0) * 100)}%</span>
            <input
              type="range"
              min="0"
              max="100"
              value={Math.round((primaryShape.explode3D ?? 0) * 100)}
              onChange={(e) => onUpdate3DModel({ explode3D: parseInt(e.target.value, 10) / 100 })}
              className="w-12 accent-amber-400 cursor-pointer"
            />
          </label>

          <button
            type="button"
            onClick={() => onUpdate3DModel({ showLabels3D: !(primaryShape.showLabels3D ?? true) })}
            className={`h-8 px-2 rounded-lg text-[11px] font-semibold border cursor-pointer ${
              primaryShape.showLabels3D !== false
                ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                : 'bg-slate-800 text-slate-300 border-slate-700'
            }`}
          >
            Labels
          </button>

          <button
            type="button"
            onClick={() =>
              onUpdate3DModel({ rotX: 22, rotY: -32, zoom3D: 1, explode3D: 0, showLabels3D: true })
            }
            className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 flex items-center justify-center cursor-pointer"
            title="Reset 3D View"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Stroke Color & Fill */}
      <div className="flex items-center gap-1 border-l border-slate-800 pl-2">
        {['#ffffff', '#ef4444', '#38bdf8', '#10b981', '#eab308'].map((col) => (
          <button
            key={col}
            type="button"
            onClick={() => onModifyColor(col)}
            className="w-5 h-5 rounded-full border border-white/25 hover:scale-110 transition-transform cursor-pointer"
            style={{ backgroundColor: col }}
            title="Stroke Color"
          />
        ))}
        {hasShapeSelected && (
          <div className="hidden sm:flex items-center gap-1 ml-1.5 pl-1.5 border-l border-slate-800">
            <button
              type="button"
              onClick={() => onModifyFill('transparent')}
              className="w-5 h-5 rounded-full border border-slate-600 text-slate-300 text-[10px] font-bold bg-slate-950 hover:scale-110 transition-transform cursor-pointer"
              title="No Fill"
            >
              ∅
            </button>
            {['#ef444430', '#38bdf830', '#10b98130', '#eab30830'].map((fillCol) => (
              <button
                key={fillCol}
                type="button"
                onClick={() => onModifyFill(fillCol)}
                className="w-5 h-5 rounded-full border border-white/20 hover:scale-110 transition-transform cursor-pointer"
                style={{ backgroundColor: fillCol }}
                title="Soft Fill"
              />
            ))}
          </div>
        )}
      </div>

      {/* Thickness */}
      <div className="hidden sm:flex items-center gap-1.5 border-l border-slate-800 pl-2">
        <Sliders className="w-3.5 h-3.5 text-slate-400" />
        <input
          type="range"
          min="1"
          max="24"
          value={Math.max(1, Math.min(24, Math.round(currentThickness)))}
          onChange={(e) => onModifyThickness(parseInt(e.target.value, 10))}
          className="w-16 accent-indigo-500 cursor-pointer"
          title="Border / Stroke Thickness"
        />
      </div>

      {/* Layer, Group, Lock, Label, Duplicate, Delete */}
      <div className="flex items-center gap-1 border-l border-slate-800 pl-2">
        <button
          type="button"
          onClick={() => onModifyLayer('front')}
          className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          title="Bring to Front"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onModifyLayer('back')}
          className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          title="Send to Back"
        >
          <ArrowDown className="w-4 h-4" />
        </button>

        {selectedIds.length >= 2 && (
          <button
            type="button"
            onClick={onGroup}
            className="h-9 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-indigo-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            title="Group Selected (Ctrl+G)"
          >
            <Layers className="w-3.5 h-3.5" /> Group
          </button>
        )}

        {hasGroup && (
          <button
            type="button"
            onClick={onUngroup}
            className="h-9 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-semibold cursor-pointer"
            title="Ungroup (Ctrl+Shift+G)"
          >
            Ungroup
          </button>
        )}

        <button
          type="button"
          onClick={onToggleLock}
          className={`w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer ${
            anyLocked
              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
              : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
          }`}
          title={anyLocked ? 'Unlock Selected' : 'Lock Selected'}
        >
          {anyLocked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
        </button>

        {primarySel.type === 'shape' && (
          <button
            type="button"
            onClick={onEditLabel}
            className="h-9 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            title="Edit Label / Text"
          >
            <Type className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Label</span>
          </button>
        )}

        <button
          type="button"
          onClick={onDuplicate}
          className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          title="Duplicate (Ctrl+D)"
        >
          <Copy className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onDelete}
          className="w-9 h-9 rounded-lg bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center cursor-pointer"
          title="Delete Selected (Del)"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

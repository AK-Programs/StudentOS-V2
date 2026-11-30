import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Box,
  Cloud,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  FolderOpen,
  Save,
  Sliders,
  StickyNote,
  Image as ImageIcon,
  Download,
  Upload,
  FileText,
  Trash2,
  PanelRight,
  Grid3X3,
  Wand2,
  Check,
  Pencil
} from 'lucide-react';

export type CloudSaveStatus = 'idle' | 'saving' | 'saved' | 'failed';

interface WhiteboardStudioTopBarProps {
  onClose: () => void;
  cloudDocTitle: string;
  onChangeDocTitle: (title: string) => void;
  cloudSaveStatus: CloudSaveStatus;
  cloudError: string | null;
  activeCloudDocId: string | null;
  onRetryCloudSave: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  stageScale: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  activeSlideIdx: number;
  slideCount: number;
  onPrevSlide: () => void;
  onNextSlide: () => void;
  thumbnailsOpen: boolean;
  onToggleThumbnails: () => void;
  onOpenAssets: () => void;
  onOpenCloudBrowser: () => void;
  onOpenSaveModal: () => void;
  moreMenuOpen: boolean;
  onToggleMoreMenu: () => void;
  onCloseMoreMenu: () => void;
  onInsertStickyNote: () => void;
  onUploadImageClick: () => void;
  onImportPackageClick: () => void;
  onExportPackage: () => void;
  onExportPNG: () => void;
  onExportPDF: () => void;
  onTogglePresentation: () => void;
  onRequestClearCanvas: () => void;
  backgroundPattern: 'plain' | 'grid' | 'dot' | 'graph' | 'ruled';
  onChangeBackgroundPattern: (p: 'plain' | 'grid' | 'dot' | 'graph' | 'ruled') => void;
  backgroundColor: string;
  onChangeBackgroundColor: (color: string) => void;
  snapToGrid: boolean;
  onToggleSnapToGrid: () => void;
  aiShapeAssistant: boolean;
  onToggleAiShapeAssistant: () => void;
}

const PAPER_SHADES = [
  { id: '#0f172a', label: 'Slate Dark' },
  { id: '#1e293b', label: 'Chalk Slate' },
  { id: '#ffffff', label: 'Paper White' }
];

export const WhiteboardStudioTopBar: React.FC<WhiteboardStudioTopBarProps> = ({
  onClose,
  cloudDocTitle,
  onChangeDocTitle,
  cloudSaveStatus,
  cloudError,
  activeCloudDocId,
  onRetryCloudSave,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  stageScale,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  activeSlideIdx,
  slideCount,
  onPrevSlide,
  onNextSlide,
  thumbnailsOpen,
  onToggleThumbnails,
  onOpenAssets,
  onOpenCloudBrowser,
  onOpenSaveModal,
  moreMenuOpen,
  onToggleMoreMenu,
  onCloseMoreMenu,
  onInsertStickyNote,
  onUploadImageClick,
  onImportPackageClick,
  onExportPackage,
  onExportPNG,
  onExportPDF,
  onTogglePresentation,
  onRequestClearCanvas,
  backgroundPattern,
  onChangeBackgroundPattern,
  backgroundColor,
  onChangeBackgroundColor,
  snapToGrid,
  onToggleSnapToGrid,
  aiShapeAssistant,
  onToggleAiShapeAssistant
}) => {
  const [editingTitle, setEditingTitle] = useState(false);

  return (
    <header className="h-14 bg-slate-900 border-b border-slate-800 px-2.5 sm:px-4 flex items-center justify-between gap-2 shrink-0 z-30">
      {/* Left: Exit + Document Title + Cloud Status */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onClose}
          className="h-10 px-3 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-semibold transition-colors border border-slate-700 flex items-center gap-1.5 shrink-0 cursor-pointer"
          title="Save and exit Whiteboard"
        >
          <ChevronLeft className="w-4 h-4" />
          <span className="hidden sm:inline">Exit</span>
        </button>

        <div className="flex items-center gap-2 min-w-0">
          {editingTitle ? (
            <input
              type="text"
              autoFocus
              value={cloudDocTitle}
              onChange={(e) => onChangeDocTitle(e.target.value)}
              onBlur={() => setEditingTitle(false)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'Escape') {
                  setEditingTitle(false);
                }
              }}
              className="h-9 px-2.5 bg-slate-950 border border-indigo-500 rounded-lg text-xs sm:text-sm font-semibold text-white w-36 sm:w-52 focus:outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => setEditingTitle(true)}
              className="group flex items-center gap-1.5 text-left min-w-0 px-2 py-1 rounded-lg hover:bg-slate-800/80 transition-colors cursor-pointer"
              title="Click to rename whiteboard"
            >
              <span className="text-xs sm:text-sm font-semibold text-slate-100 truncate max-w-[120px] sm:max-w-[200px]">
                {cloudDocTitle || 'Untitled Whiteboard'}
              </span>
              <Pencil className="w-3 h-3 text-slate-500 group-hover:text-slate-300 shrink-0 hidden sm:block" />
            </button>
          )}

          {/* Crisp Cloud Sync Status */}
          {cloudSaveStatus === 'saving' && (
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-amber-500/10 text-amber-300 border border-amber-500/25 shrink-0">
              <RefreshCw className="w-3 h-3 animate-spin" />
              Saving…
            </span>
          )}
          {cloudSaveStatus === 'saved' && (
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-emerald-500/10 text-emerald-300 border border-emerald-500/25 shrink-0">
              <CheckCircle2 className="w-3 h-3" />
              {activeCloudDocId ? 'Cloud Synced' : 'Local Saved'}
            </span>
          )}
          {cloudSaveStatus === 'failed' && (
            <button
              type="button"
              onClick={onRetryCloudSave}
              title={cloudError || 'Cloud sync failed — click to retry'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30 hover:bg-rose-500/25 transition-colors cursor-pointer shrink-0"
            >
              <AlertTriangle className="w-3 h-3" />
              <span className="hidden sm:inline">Retry Sync</span>
            </button>
          )}
          {cloudSaveStatus === 'idle' && (
            <span className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-800 text-slate-300 border border-slate-700 shrink-0">
              <Cloud className="w-3 h-3 text-sky-400" />
              Ready
            </span>
          )}
        </div>
      </div>

      {/* Center: Undo/Redo + Slide Switcher + Zoom */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        <div className="flex items-center bg-slate-950 border border-slate-800 rounded-xl p-0.5">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
            title="Redo (Ctrl+Y)"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>

        {/* Slide Switcher */}
        <div className="flex items-center bg-slate-950 border border-slate-800 rounded-xl p-0.5">
          <button
            type="button"
            disabled={activeSlideIdx <= 0}
            onClick={onPrevSlide}
            className="w-8 h-9 flex items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
            title="Previous Slide"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleThumbnails}
            className={`h-9 px-2.5 flex items-center gap-1.5 rounded-lg text-xs font-mono font-semibold transition-colors cursor-pointer ${
              thumbnailsOpen
                ? 'bg-indigo-600 text-white'
                : 'text-slate-200 hover:bg-slate-800'
            }`}
            title="Toggle Slides Panel"
          >
            <PanelRight className="w-3.5 h-3.5" />
            <span>
              {activeSlideIdx + 1}/{slideCount}
            </span>
          </button>
          <button
            type="button"
            disabled={activeSlideIdx >= slideCount - 1}
            onClick={onNextSlide}
            className="w-8 h-9 flex items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
            title="Next Slide"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Zoom Controls */}
        <div className="hidden lg:flex items-center bg-slate-950 border border-slate-800 rounded-xl p-0.5 font-mono">
          <button
            type="button"
            onClick={onZoomOut}
            className="w-8 h-9 flex items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onResetZoom}
            className="h-9 px-2 text-xs text-slate-200 hover:text-white font-semibold min-w-[50px] text-center rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            title="Reset Viewport to 100%"
          >
            {Math.round(stageScale * 100)}%
          </button>
          <button
            type="button"
            onClick={onZoomIn}
            className="w-8 h-9 flex items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Right: AI Assets + Cloud Open/Save + More */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenAssets}
          className="h-10 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          title="Browse Verified 3D Models & SVG Diagrams"
        >
          <Box className="w-4 h-4 text-sky-400" />
          <span className="hidden xl:inline">Assets 3D/SVG</span>
        </button>

        <button
          type="button"
          onClick={onOpenCloudBrowser}
          className="hidden sm:flex h-10 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold items-center gap-1.5 transition-colors cursor-pointer"
          title="Open Saved Cloud Whiteboard"
        >
          <FolderOpen className="w-4 h-4 text-sky-400" />
          <span className="hidden xl:inline">Open</span>
        </button>

        <button
          type="button"
          onClick={onOpenSaveModal}
          className="h-10 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
          title="Save Whiteboard to Cloud"
        >
          <Save className="w-4 h-4" />
          <span className="hidden sm:inline">Save</span>
        </button>

        {/* More Options Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={onToggleMoreMenu}
            className="h-10 px-2.5 sm:px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Canvas Settings, Import, Export & Tools"
          >
            <Sliders className="w-4 h-4 text-slate-300" />
            <span className="hidden md:inline">More</span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {moreMenuOpen && (
            <div className="absolute top-full right-0 mt-2 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-2.5 flex flex-col gap-1 w-64 z-50 text-xs">
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Insert & Media
              </div>
              <button
                type="button"
                onClick={() => {
                  onInsertStickyNote();
                  onCloseMoreMenu();
                }}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-amber-300 hover:bg-slate-800 font-medium text-left cursor-pointer"
              >
                <StickyNote className="w-4 h-4" /> Insert Sticky Note
              </button>
              <button
                type="button"
                onClick={() => {
                  onUploadImageClick();
                  onCloseMoreMenu();
                }}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-200 hover:bg-slate-800 font-medium text-left cursor-pointer"
              >
                <ImageIcon className="w-4 h-4 text-sky-400" /> Upload Image
              </button>

              <div className="my-1 border-t border-slate-800" />
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Canvas Paper & Assist
              </div>

              <div className="px-2 py-1 flex items-center justify-between gap-2">
                <span className="text-slate-300">Paper Pattern</span>
                <select
                  value={backgroundPattern}
                  onChange={(e) => onChangeBackgroundPattern(e.target.value as any)}
                  className="bg-slate-950 border border-slate-700 rounded-lg text-xs text-white px-2 py-1 focus:outline-none focus:border-indigo-500"
                >
                  <option value="plain">Plain</option>
                  <option value="grid">Grid</option>
                  <option value="dot">Dot Grid</option>
                  <option value="graph">Graph Paper</option>
                  <option value="ruled">Ruled Paper</option>
                </select>
              </div>

              <div className="px-2 py-1 flex items-center justify-between gap-2">
                <span className="text-slate-300">Board Tone</span>
                <div className="flex items-center gap-1.5">
                  {PAPER_SHADES.map((shade) => (
                    <button
                      key={shade.id}
                      type="button"
                      onClick={() => onChangeBackgroundColor(shade.id)}
                      className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer ${
                        backgroundColor === shade.id
                          ? 'border-indigo-400 scale-110'
                          : 'border-slate-600'
                      }`}
                      style={{ backgroundColor: shade.id }}
                      title={shade.label}
                    />
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={onToggleSnapToGrid}
                className="flex items-center justify-between px-3 py-2 rounded-xl text-slate-200 hover:bg-slate-800 font-medium cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Grid3X3 className="w-4 h-4 text-indigo-400" /> Snap to Grid
                </span>
                {snapToGrid && <Check className="w-4 h-4 text-emerald-400" />}
              </button>

              <button
                type="button"
                onClick={onToggleAiShapeAssistant}
                className="flex items-center justify-between px-3 py-2 rounded-xl text-slate-200 hover:bg-slate-800 font-medium cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Wand2 className="w-4 h-4 text-sky-400" /> Smart Shape Assist
                </span>
                {aiShapeAssistant && <Check className="w-4 h-4 text-emerald-400" />}
              </button>

              <div className="my-1 border-t border-slate-800" />
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Files & Presentation
              </div>

              <button
                type="button"
                onClick={() => {
                  onOpenCloudBrowser();
                  onCloseMoreMenu();
                }}
                className="flex sm:hidden items-center gap-2.5 px-3 py-2 rounded-xl text-sky-300 hover:bg-slate-800 font-medium text-left cursor-pointer"
              >
                <FolderOpen className="w-4 h-4" /> Open Cloud File
              </button>
              <button
                type="button"
                onClick={() => {
                  onImportPackageClick();
                  onCloseMoreMenu();
                }}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-200 hover:bg-slate-800 font-medium text-left cursor-pointer"
              >
                <Upload className="w-4 h-4 text-sky-400" /> Import (.studentos-whiteboard)
              </button>
              <button
                type="button"
                onClick={() => {
                  onExportPackage();
                  onCloseMoreMenu();
                }}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-200 hover:bg-slate-800 font-medium text-left cursor-pointer"
              >
                <Download className="w-4 h-4 text-indigo-400" /> Export (.studentos-whiteboard)
              </button>
              <button
                type="button"
                onClick={() => {
                  onExportPNG();
                  onCloseMoreMenu();
                }}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-emerald-300 hover:bg-slate-800 font-medium text-left cursor-pointer"
              >
                <Download className="w-4 h-4" /> Export Slide as PNG
              </button>
              <button
                type="button"
                onClick={() => {
                  onExportPDF();
                  onCloseMoreMenu();
                }}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-indigo-300 hover:bg-slate-800 font-medium text-left cursor-pointer"
              >
                <FileText className="w-4 h-4" /> Export All Slides PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  onTogglePresentation();
                  onCloseMoreMenu();
                }}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-200 hover:bg-slate-800 font-medium text-left cursor-pointer"
              >
                <Maximize2 className="w-4 h-4 text-slate-300" /> Presentation Mode
              </button>
              <button
                type="button"
                onClick={() => {
                  onRequestClearCanvas();
                  onCloseMoreMenu();
                }}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-rose-400 hover:bg-rose-500/15 font-medium text-left cursor-pointer"
              >
                <Trash2 className="w-4 h-4" /> Clear Current Slide
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

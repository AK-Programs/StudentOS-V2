/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra AR World — Unified Responsive Control Drawer
 *
 * Houses secondary AR controls (so mobile viewports remain clean and uncluttered):
 * A. AR Background Replacement (7 presets + custom local image) & Hand-Focused Mode
 * B. AR Workspace Presets (Study, Presentation, 3D Learning, Website, Minimal + Custom Save)
 * C. Object / Window Inspector & Snap/Alignment Guides + Presentation Focus Mode
 * D. Gesture Calibration (6 tuning parameters) & Interaction History (Undo/Redo)
 */

import React, { useState } from 'react';
import {
  BookmarkPlus,
  Crosshair,
  Eye,
  Grid,
  History,
  Image as ImageIcon,
  Layers,
  Lock,
  Maximize,
  Redo2,
  RotateCcw,
  Sliders,
  Sparkles,
  Undo2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { AR_BACKGROUND_PRESETS } from '../../../../lib/arBackgroundSegmentation';
import {
  DEFAULT_AR_CALIBRATION,
  type ArBackgroundPreset,
  type ArGestureCalibration,
  type ArHistoryEntry,
  type ArSegmentationQuality,
  type ArSnapConfig,
  type ArWorkspacePreset,
} from '../../../../lib/arWorkspaceStore';

export type ArDrawerTab = 'background' | 'presets' | 'inspector' | 'calibration';

interface ArControlDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: ArDrawerTab;
  isPhone: boolean;

  // Background & Hand Focus
  background: ArBackgroundPreset;
  onChangeBackground: (bg: ArBackgroundPreset) => void;
  handFocusMode: boolean;
  onToggleHandFocusMode: () => void;
  segmentationQuality: ArSegmentationQuality;
  onChangeSegmentationQuality: (q: ArSegmentationQuality) => void;
  onUploadCustomBackground: (url: string) => void;
  hasCustomBackground: boolean;

  // Presets
  presets: ArWorkspacePreset[];
  activePresetId: string;
  onApplyPreset: (preset: ArWorkspacePreset) => void;
  onSaveCustomPreset: (name: string) => void;

  // Inspector & Snap & Lock
  inspectorTitle: string;
  inspectorDetails: Array<{ label: string; value: string }>;
  snapConfig: ArSnapConfig;
  onChangeSnapConfig: (next: ArSnapConfig) => void;
  onCenterAndReset: () => void;
  presentationMode: boolean;
  onTogglePresentationMode: () => void;
  transformLocked: boolean;
  onToggleTransformLock: () => void;

  // Calibration & History
  calibration: ArGestureCalibration;
  onChangeCalibration: (next: ArGestureCalibration) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  historyEntries: Array<ArHistoryEntry<unknown>>;
}

export const ArControlDrawer: React.FC<ArControlDrawerProps> = ({
  isOpen,
  onClose,
  initialTab = 'background',
  isPhone,
  background,
  onChangeBackground,
  handFocusMode,
  onToggleHandFocusMode,
  segmentationQuality,
  onChangeSegmentationQuality,
  onUploadCustomBackground,
  hasCustomBackground,
  presets,
  activePresetId,
  onApplyPreset,
  onSaveCustomPreset,
  inspectorTitle,
  inspectorDetails,
  snapConfig,
  onChangeSnapConfig,
  onCenterAndReset,
  presentationMode,
  onTogglePresentationMode,
  transformLocked,
  onToggleTransformLock,
  calibration,
  onChangeCalibration,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  historyEntries,
}) => {
  const [tab, setTab] = useState<ArDrawerTab>(initialTab);
  const [customPresetName, setCustomPresetName] = useState('');

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    onUploadCustomBackground(url);
    onChangeBackground('custom_image');
  };

  return (
    <div
      className={`fixed z-[85] bg-slate-950/95 border border-slate-700 shadow-2xl flex flex-col overflow-hidden text-slate-100 ${
        isPhone
          ? 'bottom-0 left-0 right-0 max-h-[78vh] rounded-t-2xl border-b-0'
          : 'top-14 right-3 bottom-16 w-[350px] max-w-[92vw] rounded-2xl'
      }`}
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 text-xs font-bold text-white">
          <Sparkles className="w-4 h-4 text-sky-400" />
          <span>AR Studio Controls</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close AR Studio Controls"
          className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Section Tabs */}
      <div className="px-2.5 py-2 bg-slate-900/70 border-b border-slate-800 grid grid-cols-4 gap-1 text-[11px] shrink-0">
        {(
          [
            { id: 'background', label: 'Backdrop', icon: ImageIcon },
            { id: 'presets', label: 'Presets', icon: Layers },
            { id: 'inspector', label: 'Inspect', icon: Crosshair },
            { id: 'calibration', label: 'Tune', icon: Sliders },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`py-1.5 px-1 rounded-lg font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                active ? 'bg-sky-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              <Icon className="w-3 h-3" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
        {tab === 'background' && (
          <div className="space-y-3.5">
            {/* Hand-Focused Mode Toggle */}
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-white flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-sky-400" />
                    Hand-Focused Mode
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Isolates your tracked hands locally and hides background room, face, and clothing.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onToggleHandFocusMode}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer ${
                    handFocusMode
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {handFocusMode ? 'On' : 'Off'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800 text-[11px]">
                <span className="text-slate-400">Isolation Quality</span>
                <div className="flex gap-1">
                  {(['performance', 'balanced', 'quality'] as const).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => onChangeSegmentationQuality(q)}
                      className={`px-2 py-0.5 rounded capitalize cursor-pointer ${
                        segmentationQuality === q
                          ? 'bg-sky-600 text-white font-semibold'
                          : 'bg-slate-950 text-slate-400 border border-slate-800'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 7 Background Presets */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-200">Select AR Background</span>
                {background !== 'original' && (
                  <button
                    type="button"
                    onClick={() => onChangeBackground('original')}
                    className="text-[11px] text-sky-400 hover:underline cursor-pointer"
                  >
                    Reset to Camera
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-1.5">
                {AR_BACKGROUND_PRESETS.map((bg) => {
                  const active = background === bg.id;
                  return (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => onChangeBackground(bg.id)}
                      className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                        active
                          ? 'bg-sky-950/90 border-sky-400 text-white'
                          : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <div>
                        <div className="font-semibold">{bg.label}</div>
                        <div className="text-[11px] text-slate-400">{bg.description}</div>
                      </div>
                      {active && <span className="px-2 py-0.5 rounded bg-sky-600 text-[10px] font-bold">Active</span>}
                    </button>
                  );
                })}
              </div>

              <label className="mt-2 p-2.5 rounded-xl bg-slate-900 border border-dashed border-slate-700 hover:border-sky-500 flex items-center justify-center gap-2 text-xs font-semibold text-sky-300 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{hasCustomBackground ? 'Change Custom Background Image' : 'Upload Local Background Image'}</span>
                <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
              </label>
            </div>
          </div>
        )}

        {tab === 'presets' && (
          <div className="space-y-3">
            <p className="text-[11px] text-slate-400">
              Switch AR workspace presets cleanly or save your current window, backdrop, snap, and gesture tuning for your account.
            </p>
            <div className="space-y-1.5">
              {presets.map((p) => {
                const active = activePresetId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onApplyPreset(p)}
                    className={`w-full p-2.5 rounded-xl border text-left cursor-pointer ${
                      active
                        ? 'bg-indigo-950/90 border-indigo-400 text-white'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span>{p.name}</span>
                      {active && <span className="text-[10px] text-indigo-300">Active</span>}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">{p.description}</p>
                  </button>
                );
              })}
            </div>

            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
              <div className="font-semibold text-white flex items-center gap-1.5">
                <BookmarkPlus className="w-3.5 h-3.5 text-sky-400" />
                Save Current Workspace Preset
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={customPresetName}
                  onChange={(e) => setCustomPresetName(e.target.value)}
                  placeholder="Preset name (e.g. Lab Study)"
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    onSaveCustomPreset(customPresetName.trim() || 'My AR Setup');
                    setCustomPresetName('');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === 'inspector' && (
          <div className="space-y-3">
            {/* Object / Panel Inspector */}
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
              <div className="font-bold text-white flex items-center justify-between">
                <span>Inspector · {inspectorTitle}</span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    transformLocked ? 'bg-amber-950 text-amber-300 border border-amber-500/50' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {transformLocked ? 'Locked' : 'Unlocked'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                {inspectorDetails.map((row) => (
                  <div key={row.label} className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800">
                    <div className="text-slate-400">{row.label}</div>
                    <div className="font-mono text-sky-300 font-semibold truncate">{row.value}</div>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={onToggleTransformLock}
                  className={`flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                    transformLocked
                      ? 'bg-amber-600 hover:bg-amber-500 text-white'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                  }`}
                >
                  {transformLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                  <span>{transformLocked ? 'Unlock Transform' : 'Lock Transform'}</span>
                </button>
                <button
                  type="button"
                  onClick={onCenterAndReset}
                  className="py-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Center</span>
                </button>
              </div>
            </div>

            {/* Snap & Alignment */}
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white flex items-center gap-1.5">
                  <Grid className="w-3.5 h-3.5 text-sky-400" />
                  Snap &amp; Alignment Grid
                </span>
                <button
                  type="button"
                  onClick={() => onChangeSnapConfig({ ...snapConfig, enabled: !snapConfig.enabled })}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    snapConfig.enabled ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {snapConfig.enabled ? 'Enabled' : 'Off'}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <label className="space-y-1">
                  <span className="text-slate-400">Rotation Snap ({snapConfig.rotationStepDeg}°)</span>
                  <input
                    type="range"
                    min={5}
                    max={45}
                    step={5}
                    value={snapConfig.rotationStepDeg}
                    onChange={(e) =>
                      onChangeSnapConfig({ ...snapConfig, rotationStepDeg: Number(e.target.value) })
                    }
                    className="w-full accent-sky-400"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Grid Step ({snapConfig.gridStepPx}px)</span>
                  <input
                    type="range"
                    min={12}
                    max={64}
                    step={4}
                    value={snapConfig.gridStepPx}
                    onChange={(e) => onChangeSnapConfig({ ...snapConfig, gridStepPx: Number(e.target.value) })}
                    className="w-full accent-sky-400"
                  />
                </label>
              </div>
            </div>

            {/* Focus / Presentation Mode */}
            <button
              type="button"
              onClick={onTogglePresentationMode}
              className={`w-full p-3 rounded-xl border font-semibold flex items-center justify-between cursor-pointer ${
                presentationMode
                  ? 'bg-indigo-600 border-indigo-400 text-white'
                  : 'bg-slate-900 border-slate-800 text-slate-200 hover:border-sky-500/60'
              }`}
            >
              <span className="flex items-center gap-2">
                <Maximize className="w-4 h-4" />
                {presentationMode ? 'Exit Focus & Presentation Mode' : 'Enter Focus & Presentation Mode'}
              </span>
              <span className="text-[11px] opacity-85">{presentationMode ? 'Active' : 'Off'}</span>
            </button>
          </div>
        )}

        {tab === 'calibration' && (
          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-sky-400" />
                  Gesture Tuning
                </span>
                <button
                  type="button"
                  onClick={() => onChangeCalibration({ ...DEFAULT_AR_CALIBRATION })}
                  className="text-[11px] text-sky-400 hover:underline cursor-pointer"
                >
                  Reset Defaults
                </button>
              </div>

              {(
                [
                  { key: 'pointerSensitivity', label: 'Pointer Sensitivity', min: 0.5, max: 1.8, step: 0.1 },
                  { key: 'pinchThreshold', label: 'Pinch Threshold', min: 0.24, max: 0.46, step: 0.02 },
                  { key: 'gestureSmoothing', label: 'Smoothing Responsiveness', min: 0.2, max: 0.8, step: 0.05 },
                  { key: 'scrollSensitivity', label: 'Scroll Sensitivity', min: 0.5, max: 2.0, step: 0.1 },
                  { key: 'transformSensitivity', label: 'Scale/Rotate Sensitivity', min: 0.5, max: 2.0, step: 0.1 },
                  { key: 'gestureCooldownMs', label: 'Click Cooldown (ms)', min: 250, max: 900, step: 50 },
                ] as const
              ).map((cfg) => (
                <label key={cfg.key} className="block space-y-1 text-[11px]">
                  <div className="flex justify-between text-slate-300">
                    <span>{cfg.label}</span>
                    <span className="font-mono text-sky-300">{calibration[cfg.key]}</span>
                  </div>
                  <input
                    type="range"
                    min={cfg.min}
                    max={cfg.max}
                    step={cfg.step}
                    value={calibration[cfg.key]}
                    onChange={(e) =>
                      onChangeCalibration({ ...calibration, [cfg.key]: Number(e.target.value) })
                    }
                    className="w-full accent-sky-400"
                  />
                </label>
              ))}
            </div>

            {/* Undo / Redo & History */}
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-sky-400" />
                  Interaction History
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={!canUndo}
                    onClick={onUndo}
                    className="px-2 py-1 rounded bg-slate-800 disabled:opacity-40 text-slate-200 flex items-center gap-1 cursor-pointer"
                  >
                    <Undo2 className="w-3 h-3" /> Undo
                  </button>
                  <button
                    type="button"
                    disabled={!canRedo}
                    onClick={onRedo}
                    className="px-2 py-1 rounded bg-slate-800 disabled:opacity-40 text-slate-200 flex items-center gap-1 cursor-pointer"
                  >
                    <Redo2 className="w-3 h-3" /> Redo
                  </button>
                </div>
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1 text-[11px]">
                {historyEntries
                  .slice()
                  .reverse()
                  .slice(0, 12)
                  .map((entry) => (
                    <div
                      key={entry.id}
                      className="px-2 py-1 rounded bg-slate-950 border border-slate-800/80 flex items-center justify-between gap-2"
                    >
                      <span className="text-slate-300 truncate">{entry.label}</span>
                      <span className="text-[10px] font-mono text-slate-500 shrink-0">
                        {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

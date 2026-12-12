/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Compact Collapsible AR Control Sheet / Drawer
 * Houses Background & Hand Focus Mode, Calibration & Sensitivity, Workspace Presets,
 * Snap & Alignment, and Session History (Undo / Redo) cleanly without cluttering the viewport.
 */

import React, { useState } from 'react';
import {
  Grid3X3,
  History,
  Image as ImageIcon,
  Layers,
  Lock,
  RotateCcw,
  Sliders,
  Sparkles,
  Unlock,
  Upload,
  Undo2,
  Redo2,
  X,
  Check,
  Plus,
} from 'lucide-react';
import {
  AR_BACKGROUND_PRESETS,
  type ArBackgroundConfig,
  type ArBackgroundPreset,
  type ArSegmentationQuality,
} from '../../../../lib/arBackgroundSegmentation';
import type { GestureCalibrationSettings } from '../../../../lib/arHandTrackingEngine';
import type {
  ArHistoryEntry,
  ArSnapSettings,
  ArWorkspacePreset,
} from '../../../../lib/arWorkspaceStore';

export type ArDrawerTab = 'background' | 'calibration' | 'presets' | 'snap' | 'history';

interface ArControlDrawerProps {
  open: boolean;
  initialTab?: ArDrawerTab;
  isMobile: boolean;
  onClose: () => void;
  // Background & Hand Focus
  backgroundConfig: ArBackgroundConfig;
  onChangeBackground: React.Dispatch<React.SetStateAction<ArBackgroundConfig>>;
  segmenterMode: 'passthrough' | 'segmenter_hand_focus' | 'landmark_mask_fallback';
  // Calibration
  calibration: GestureCalibrationSettings;
  onChangeCalibration: (patch: Partial<GestureCalibrationSettings>) => void;
  onResetCalibration: () => void;
  // Presets
  presets: ArWorkspacePreset[];
  activePresetId: string | null;
  onApplyPreset: (preset: ArWorkspacePreset) => void;
  onSaveCustomPreset: (name: string) => void;
  // Snap
  snap: ArSnapSettings;
  onChangeSnap: React.Dispatch<React.SetStateAction<ArSnapSettings>>;
  // History & Lock
  history: ArHistoryEntry[];
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  transformLocked: boolean;
  onToggleTransformLock: () => void;
}

export const ArControlDrawer: React.FC<ArControlDrawerProps> = ({
  open,
  initialTab = 'background',
  isMobile,
  onClose,
  backgroundConfig,
  onChangeBackground,
  segmenterMode,
  calibration,
  onChangeCalibration,
  onResetCalibration,
  presets,
  activePresetId,
  onApplyPreset,
  onSaveCustomPreset,
  snap,
  onChangeSnap,
  history,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  transformLocked,
  onToggleTransformLock,
}) => {
  const [tab, setTab] = useState<ArDrawerTab>(initialTab);
  const [customPresetName, setCustomPresetName] = useState('');

  if (!open) return null;

  const handleUploadCustomImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChangeBackground((prev) => ({
          ...prev,
          preset: 'custom_image',
          customImageUrl: reader.result as string,
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      data-testid="ar-control-drawer"
      data-ar-hud="true"
      className={`fixed z-40 bg-slate-950/95 border border-slate-800 shadow-2xl flex flex-col ${
        isMobile
          ? 'inset-x-2 bottom-16 max-h-[68vh] rounded-2xl'
          : 'right-4 bottom-20 w-[390px] max-h-[72vh] rounded-2xl'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-2 text-xs font-bold text-white">
          <Sliders className="w-4 h-4 text-sky-400" />
          <span>AR Workspace Controls</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
          aria-label="Close AR Controls"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-1 px-3 py-2 border-b border-slate-800/80 overflow-x-auto shrink-0">
        {(
          [
            { id: 'background', label: 'Background', icon: ImageIcon },
            { id: 'presets', label: 'Presets', icon: Layers },
            { id: 'calibration', label: 'Gestures', icon: Sparkles },
            { id: 'snap', label: 'Snap', icon: Grid3X3 },
            { id: 'history', label: 'History', icon: History },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
        {/* BACKGROUND & HAND FOCUS MODE */}
        {tab === 'background' && (
          <div className="space-y-4">
            {/* Hand Focus Mode Master Toggle */}
            <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-white">Hand Focus Mode</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Isolates tracked hands and suppresses room, face, and body clutter locally.
                </div>
              </div>
              <button
                type="button"
                data-testid="ar-hand-focus-toggle"
                onClick={() =>
                  onChangeBackground((prev) => ({ ...prev, handFocusMode: !prev.handFocusMode }))
                }
                className={`px-3 py-1.5 rounded-lg font-bold shrink-0 cursor-pointer ${
                  backgroundConfig.handFocusMode
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                {backgroundConfig.handFocusMode ? 'On' : 'Off'}
              </button>
            </div>

            {/* Active Segmentation Pipeline Status */}
            <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
              <span>Pipeline Mode:</span>
              <span className="font-medium text-sky-300">
                {segmenterMode === 'passthrough'
                  ? 'Direct Camera Feed'
                  : segmenterMode === 'segmenter_hand_focus'
                  ? 'MediaPipe Segmentation + Hand Hull'
                  : 'Local Hand-Mask Fallback'}
              </span>
            </div>

            {/* Quality Setting */}
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-300">Segmentation Quality</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['performance', 'balanced', 'quality'] as ArSegmentationQuality[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onChangeBackground((prev) => ({ ...prev, quality: q }))}
                    className={`py-2 rounded-lg font-semibold capitalize cursor-pointer border ${
                      backgroundConfig.quality === q
                        ? 'bg-sky-600/20 border-sky-500 text-sky-200'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            {/* Selectable Backgrounds */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-300">Background Surface</span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeBackground((prev) => ({
                      ...prev,
                      preset: 'original',
                      handFocusMode: false,
                    }))
                  }
                  className="text-[11px] text-sky-400 hover:text-sky-300 font-semibold cursor-pointer"
                >
                  Reset to Original
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {AR_BACKGROUND_PRESETS.filter((p) => p.id !== 'custom_image').map((p) => {
                  const selected = backgroundConfig.preset === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      data-testid={`ar-bg-preset-${p.id}`}
                      onClick={() =>
                        onChangeBackground((prev) => ({
                          ...prev,
                          preset: p.id as ArBackgroundPreset,
                        }))
                      }
                      className={`text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-sky-600/20 border-sky-500 text-white'
                          : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="font-semibold flex items-center justify-between gap-1">
                        <span>{p.label}</span>
                        {selected && <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">
                        {p.description}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Custom Local Background Image Upload */}
              <label className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 cursor-pointer">
                <div className="flex items-center gap-2">
                  <Upload className="w-4 h-4 text-sky-400 shrink-0" />
                  <div>
                    <div className="font-semibold text-white">Custom Background Image</div>
                    <div className="text-[10px] text-slate-400">
                      Stays 100% local in your browser — never uploaded
                    </div>
                  </div>
                </div>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadCustomImage}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        )}

        {/* WORKSPACE PRESETS (Feature A) */}
        {tab === 'presets' && (
          <div className="space-y-4">
            <div className="space-y-2">
              {presets.map((preset) => {
                const isActive = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`ar-preset-${preset.id}`}
                    onClick={() => onApplyPreset(preset)}
                    className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                      isActive
                        ? 'bg-sky-600/20 border-sky-500 text-white'
                        : 'bg-slate-900 border-slate-800 text-slate-200 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{preset.name}</span>
                      <span className="text-[10px] text-slate-400">
                        {preset.mode === 'spatial_veylentra' ? 'Website AR' : '3D Learning'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">{preset.description}</p>
                  </button>
                );
              })}
            </div>

            {/* Save Current Configuration */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!customPresetName.trim()) return;
                onSaveCustomPreset(customPresetName.trim());
                setCustomPresetName('');
              }}
              className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2"
            >
              <div className="font-semibold text-white">Save Current Workspace Preset</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customPresetName}
                  onChange={(e) => setCustomPresetName(e.target.value)}
                  placeholder="Preset name (e.g., Physics Lab)"
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Save</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* GESTURE CALIBRATION & SENSITIVITY (Feature E) */}
        {tab === 'calibration' && (
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-white">Gesture Tuning</span>
              <button
                type="button"
                onClick={onResetCalibration}
                className="text-[11px] text-sky-400 hover:text-sky-300 font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Defaults</span>
              </button>
            </div>

            {[
              {
                key: 'pointerSensitivity' as const,
                label: 'Pointer Sensitivity',
                min: 0.5,
                max: 1.8,
                step: 0.05,
                fmt: (v: number) => `${v.toFixed(2)}×`,
              },
              {
                key: 'pinchThreshold' as const,
                label: 'Pinch Activation Distance',
                min: 0.24,
                max: 0.48,
                step: 0.02,
                fmt: (v: number) => `${Math.round(v * 100)}% palm`,
              },
              {
                key: 'gestureSmoothing' as const,
                label: 'Landmark Responsiveness',
                min: 0.15,
                max: 0.75,
                step: 0.05,
                fmt: (v: number) => `${Math.round(v * 100)}%`,
              },
              {
                key: 'scrollSensitivity' as const,
                label: 'Scroll Sensitivity',
                min: 0.5,
                max: 2.0,
                step: 0.1,
                fmt: (v: number) => `${v.toFixed(1)}×`,
              },
              {
                key: 'transformSensitivity' as const,
                label: 'Two-Hand Transform Speed',
                min: 0.5,
                max: 1.8,
                step: 0.05,
                fmt: (v: number) => `${v.toFixed(2)}×`,
              },
              {
                key: 'gestureCooldownMs' as const,
                label: 'Click Cooldown',
                min: 250,
                max: 900,
                step: 50,
                fmt: (v: number) => `${v}ms`,
              },
            ].map((ctrl) => (
              <div key={ctrl.key} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-300">{ctrl.label}</span>
                  <span className="font-mono text-sky-300 tabular-nums">
                    {ctrl.fmt(calibration[ctrl.key])}
                  </span>
                </div>
                <input
                  type="range"
                  min={ctrl.min}
                  max={ctrl.max}
                  step={ctrl.step}
                  value={calibration[ctrl.key]}
                  onChange={(e) => onChangeCalibration({ [ctrl.key]: Number(e.target.value) })}
                  className="w-full accent-sky-500 cursor-pointer"
                />
              </div>
            ))}
          </div>
        )}

        {/* SNAP & ALIGNMENT (Feature C) */}
        {tab === 'snap' && (
          <div className="space-y-3.5">
            <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-white">Grid &amp; Angle Snapping</div>
                <div className="text-[11px] text-slate-400">
                  Aligns object position, scale, and rotation to crisp increments.
                </div>
              </div>
              <button
                type="button"
                data-testid="ar-snap-toggle"
                onClick={() => onChangeSnap((prev) => ({ ...prev, enabled: !prev.enabled }))}
                className={`px-3 py-1.5 rounded-lg font-bold shrink-0 cursor-pointer ${
                  snap.enabled ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                {snap.enabled ? 'On' : 'Off'}
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-white">Alignment Grid &amp; Guides</div>
                <div className="text-[11px] text-slate-400">
                  Show subtle spatial reference axes around objects.
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onChangeSnap((prev) => ({ ...prev, showGridGuides: !prev.showGridGuides }))
                }
                className={`px-3 py-1.5 rounded-lg font-bold shrink-0 cursor-pointer ${
                  snap.showGridGuides ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                {snap.showGridGuides ? 'Visible' : 'Hidden'}
              </button>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300">Rotation Snap Step</span>
                <span className="font-mono text-sky-300 tabular-nums">{snap.rotationStepDeg}°</span>
              </div>
              <input
                type="range"
                min={5}
                max={45}
                step={5}
                value={snap.rotationStepDeg}
                onChange={(e) =>
                  onChangeSnap((prev) => ({ ...prev, rotationStepDeg: Number(e.target.value) }))
                }
                className="w-full accent-sky-500 cursor-pointer"
              />
            </div>
          </div>
        )}

        {/* INTERACTION HISTORY & TRANSFORM LOCK (Feature F & Priority 1 Lock) */}
        {tab === 'history' && (
          <div className="space-y-3.5">
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {transformLocked ? (
                  <Lock className="w-4 h-4 text-amber-400" />
                ) : (
                  <Unlock className="w-4 h-4 text-emerald-400" />
                )}
                <span className="font-semibold text-white">
                  {transformLocked ? 'Transform Locked' : 'Transform Unlocked'}
                </span>
              </div>
              <button
                type="button"
                onClick={onToggleTransformLock}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  transformLocked
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                }`}
              >
                {transformLocked ? 'Unlock' : 'Lock'}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="ar-history-undo"
                disabled={!canUndo}
                onClick={onUndo}
                className="flex-1 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border border-slate-800 text-slate-200 font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Undo</span>
              </button>
              <button
                type="button"
                data-testid="ar-history-redo"
                disabled={!canRedo}
                onClick={onRedo}
                className="flex-1 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border border-slate-800 text-slate-200 font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Redo2 className="w-3.5 h-3.5" />
                <span>Redo</span>
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold text-slate-300">
                Session Action Log ({history.length})
              </div>
              {history.length === 0 ? (
                <p className="text-[11px] text-slate-500 py-3 text-center">
                  No workspace transform actions recorded yet. Camera frames and landmarks are never stored.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-52 overflow-y-auto">
                  {history.slice(0, 15).map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-900/90 border border-slate-800 text-[11px]"
                    >
                      <span className="text-slate-200 font-medium">{entry.label}</span>
                      <span className="text-slate-500 tabular-nums">
                        {new Date(entry.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

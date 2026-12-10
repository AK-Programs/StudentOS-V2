/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * useAgentVoice Hook & UI Components
 * - Default Engine (0 MB): Native browser window.speechSynthesis
 * - Opt-In Neural Upgrade: Phonon-TTS (only downloaded when user explicitly confirms)
 * - Explicit Permission Ask: "Download the AI voice? It is about 20 MB and stays on this device."
 * - Real AI Voice Switch state: Off | Downloading | On
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  agentVoiceService,
  ENGLISH_VOICE_CATALOG,
  parseMoodAndCleanText,
  type AgentVoiceMood,
  type AiVoiceSwitchState,
  type PhononVoiceId,
  type UserVoiceSelection,
  type VoiceDownloadProgress,
} from '../lib/agentVoiceService';
import {
  Sparkles,
  Volume2,
  Check,
  ChevronDown,
  Loader2,
  AlertCircle,
} from 'lucide-react';

export interface UseAgentVoiceOptions {
  agent: 'byte' | 'kreylis';
  onTranscript?: (transcript: string) => void;
}

export const AI_VOICE_PERMISSION_TEXT =
  'Download the AI voice? It is about 20 MB and stays on this device.';

export function formatVoiceProgressLine(progress: VoiceDownloadProgress | null): string {
  if (!progress) return 'Downloading AI voice...';
  if (progress.total && progress.total > 0) {
    const loadedMb = (progress.loaded / (1024 * 1024)).toFixed(1);
    const totalMb = (progress.total / (1024 * 1024)).toFixed(1);
    const pct = progress.percent ?? Math.min(100, Math.round((progress.loaded / progress.total) * 100));
    return `Downloading AI voice... ${pct}% (${loadedMb} / ${totalMb} MB)`;
  }
  if (progress.loaded > 0) {
    const loadedMb = (progress.loaded / (1024 * 1024)).toFixed(1);
    return `Downloading AI voice... ${loadedMb} MB`;
  }
  return 'Downloading AI voice...';
}

export function useAgentVoice({ agent, onTranscript }: UseAgentVoiceOptions) {
  const [isSpeaking, setIsSpeaking] = useState(agentVoiceService.getIsSpeaking());
  const [audioLevel, setAudioLevel] = useState(agentVoiceService.getAudioLevel());
  const [isMuted, setIsMuted] = useState(agentVoiceService.isMuted());
  const [isHdEnabled, setIsHdEnabled] = useState(agentVoiceService.isHdVoiceEnabled());
  const [isModelLoading, setIsModelLoading] = useState(agentVoiceService.isModelLoading());
  const [aiVoiceState, setAiVoiceState] = useState<AiVoiceSwitchState>(
    agentVoiceService.getAiVoiceState()
  );
  const [downloadProgress, setDownloadProgress] = useState<VoiceDownloadProgress | null>(
    agentVoiceService.getDownloadProgress()
  );
  const [downloadError, setDownloadError] = useState<string | null>(
    agentVoiceService.getDownloadError()
  );
  const [userVoice, setUserVoiceState] = useState<UserVoiceSelection>(
    agentVoiceService.getUserVoice(agent)
  );

  const [isListening, setIsListening] = useState(false);
  const [showUpgradePrompt, setShowUpgradePrompt] = useState(false);
  const [currentMood, setCurrentMood] = useState<AgentVoiceMood>('calm');

  const recognitionRef = useRef<any>(null);

  // Sync state changes from voice service
  useEffect(() => {
    const unsub = agentVoiceService.subscribe(() => {
      setIsSpeaking(agentVoiceService.getIsSpeaking());
      setAudioLevel(agentVoiceService.getAudioLevel());
      setIsMuted(agentVoiceService.isMuted());
      setIsHdEnabled(agentVoiceService.isHdVoiceEnabled());
      setIsModelLoading(agentVoiceService.isModelLoading());
      setAiVoiceState(agentVoiceService.getAiVoiceState());
      setDownloadProgress(agentVoiceService.getDownloadProgress());
      setDownloadError(agentVoiceService.getDownloadError());
      setUserVoiceState(agentVoiceService.getUserVoice(agent));
    });
    return unsub;
  }, [agent]);

  const toggleMute = useCallback(() => {
    agentVoiceService.setMuted(!agentVoiceService.isMuted());
  }, []);

  const setUserVoice = useCallback(
    (voice: UserVoiceSelection) => {
      agentVoiceService.setUserVoice(agent, voice);
    },
    [agent]
  );

  const openUpgradePrompt = useCallback(() => {
    agentVoiceService.clearDownloadError();
    setShowUpgradePrompt(true);
  }, []);

  const setHdVoice = useCallback((enabled: boolean) => {
    if (enabled) {
      agentVoiceService.clearDownloadError();
      setShowUpgradePrompt(true);
      return;
    }
    agentVoiceService.setHdVoiceEnabled(false);
    setShowUpgradePrompt(false);
  }, []);

  const acceptUpgrade = useCallback(async () => {
    agentVoiceService.setOptInChoice('accepted');
    setShowUpgradePrompt(false);
    await agentVoiceService.loadPhononModel();
  }, []);

  const declineUpgrade = useCallback(() => {
    agentVoiceService.setOptInChoice('declined');
    setShowUpgradePrompt(false);
  }, []);

  const toggleAiVoice = useCallback(() => {
    const state = agentVoiceService.getAiVoiceState();
    if (state === 'on' || state === 'downloading') {
      agentVoiceService.setHdVoiceEnabled(false);
      setShowUpgradePrompt(false);
    } else {
      agentVoiceService.clearDownloadError();
      setShowUpgradePrompt(true);
    }
  }, []);

  const maybePromptOnFirstVoiceTap = useCallback(() => {
    if (agentVoiceService.getOptInChoice() === null && !agentVoiceService.isHdVoiceEnabled()) {
      setShowUpgradePrompt(true);
    }
  }, []);

  // Barge-in stop
  const stop = useCallback(() => {
    agentVoiceService.stop();
  }, []);

  // Speak with opt-in prompt check on first voice tap
  const speak = useCallback(
    async (
      text: string,
      options?: {
        voiceOverride?: PhononVoiceId;
        onStart?: () => void;
        onEnd?: () => void;
        onError?: (err: any) => void;
      }
    ) => {
      const { mood } = parseMoodAndCleanText(text);
      setCurrentMood(mood);

      if (agentVoiceService.getOptInChoice() === null && !agentVoiceService.isHdVoiceEnabled()) {
        setShowUpgradePrompt(true);
      }

      return agentVoiceService.speak(text, {
        agent,
        voiceOverride: options?.voiceOverride,
        onStart: options?.onStart,
        onEnd: options?.onEnd,
        onError: options?.onError,
      });
    },
    [agent]
  );

  // Voice Input with immediate barge-in
  const startListening = useCallback(() => {
    agentVoiceService.stop();

    const SpeechRecognition =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition ||
      (window as any).msSpeechRecognition;

    if (!SpeechRecognition) {
      console.warn('[useAgentVoice] SpeechRecognition not supported in browser.');
      return;
    }

    try {
      const rec = new SpeechRecognition();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = 'en-US';

      rec.onstart = () => {
        setIsListening(true);
      };

      rec.onresult = (event: any) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        if (transcript.trim() && onTranscript) {
          onTranscript(transcript.trim());
        }
      };

      rec.onerror = (err: any) => {
        console.warn('[useAgentVoice] Speech recognition error:', err);
        setIsListening(false);
      };

      rec.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = rec;
      rec.start();
    } catch (err) {
      console.warn('[useAgentVoice] Failed to start speech recognition:', err);
      setIsListening(false);
    }
  }, [onTranscript]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    setIsListening(false);
  }, []);

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }, [isListening, startListening, stopListening]);

  return {
    speak,
    stop,
    isSpeaking,
    audioLevel,
    isMuted,
    toggleMute,
    userVoice,
    setUserVoice,
    isHdEnabled,
    setHdVoice,
    isModelLoading,
    aiVoiceState,
    downloadProgress,
    downloadError,
    toggleAiVoice,
    openUpgradePrompt,
    maybePromptOnFirstVoiceTap,
    currentMood,
    isListening,
    startListening,
    stopListening,
    toggleListening,
    showUpgradePrompt,
    setShowUpgradePrompt,
    acceptUpgrade,
    declineUpgrade,
    agentDisplayName: agent === 'kreylis' ? 'Kreylis' : 'Byte',
  };
}

/**
 * Opt-In Neural Upgrade Permission Card
 */
export const VoiceUpgradePromptCard: React.FC<{
  agentName?: 'Byte' | 'Kreylis';
  onAccept: () => void;
  onDecline: () => void;
  isDownloading?: boolean;
  downloadProgress?: VoiceDownloadProgress | null;
  downloadError?: string | null;
  className?: string;
}> = ({
  onAccept,
  onDecline,
  isDownloading = false,
  downloadProgress = null,
  downloadError = null,
  className = '',
}) => {
  return (
    <div
      className={`rounded-2xl border border-indigo-500/35 bg-slate-900/95 p-3.5 shadow-xl backdrop-blur-md transition-all ${className}`}
      role="alert"
    >
      <div className="flex items-start gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300">
          <Sparkles className="h-4 w-4" />
        </div>
        <div className="flex-1 min-w-0 space-y-2">
          <p className="text-xs font-semibold text-white leading-snug">
            {AI_VOICE_PERMISSION_TEXT}
          </p>

          {isDownloading && (
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-sky-300 font-medium">
                <Loader2 className="h-3 w-3 animate-spin shrink-0" />
                <span>{formatVoiceProgressLine(downloadProgress)}</span>
              </div>
              {downloadProgress?.percent != null && (
                <div className="h-1 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-sky-400 transition-all duration-200"
                    style={{ width: `${downloadProgress.percent}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {downloadError && !isDownloading && (
            <div className="flex items-center gap-1.5 text-[11px] text-rose-300 font-medium">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{downloadError}</span>
            </div>
          )}

          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              disabled={isDownloading}
              onClick={onAccept}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-50 active:scale-95 transition-all cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Yes</span>
            </button>
            <button
              type="button"
              disabled={isDownloading}
              onClick={onDecline}
              className="rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-700/80 hover:text-white disabled:opacity-50 transition-all cursor-pointer"
            >
              No
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Reusable "AI voice" switch showing real state: Off | Downloading | On
 */
export const AiVoiceSwitch: React.FC<{
  aiVoiceState: AiVoiceSwitchState;
  onToggle: () => void;
  downloadProgress?: VoiceDownloadProgress | null;
  downloadError?: string | null;
  compact?: boolean;
  className?: string;
}> = ({
  aiVoiceState,
  onToggle,
  downloadProgress = null,
  downloadError = null,
  compact = false,
  className = '',
}) => {
  const isOn = aiVoiceState === 'on';
  const isDownloading = aiVoiceState === 'downloading';
  const stateLabel = isDownloading ? 'Downloading' : isOn ? 'On' : 'Off';

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className={`${compact ? 'text-[11px]' : 'text-xs'} font-bold text-white`}>
              AI voice
            </span>
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                isDownloading
                  ? 'bg-sky-500/15 text-sky-300 border-sky-400/35'
                  : isOn
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'
                  : 'bg-slate-800 text-slate-300 border-slate-700'
              }`}
            >
              {stateLabel}
            </span>
          </div>
          {!compact && (
            <p className="text-[11px] text-slate-400 mt-0.5">
              {isOn
                ? 'On-device AI voice active (turn off anytime to use Web Speech)'
                : isDownloading
                ? 'Downloading AI voice into browser cache...'
                : 'Using built-in Web Speech (0 MB)'}
            </p>
          )}
        </div>

        <button
          type="button"
          role="switch"
          aria-label="AI voice"
          aria-checked={isOn || isDownloading}
          onClick={onToggle}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
            isDownloading
              ? 'bg-sky-600/80 border-sky-400/50'
              : isOn
              ? 'bg-emerald-500 border-emerald-400/50'
              : 'bg-slate-800 border-slate-600'
          }`}
        >
          <span
            className={`inline-flex h-4 w-4 transform items-center justify-center rounded-full bg-white shadow transition-transform ${
              isOn || isDownloading ? 'translate-x-6' : 'translate-x-1'
            }`}
          >
            {isDownloading && <Loader2 className="h-2.5 w-2.5 animate-spin text-sky-600" />}
          </span>
        </button>
      </div>

      {isDownloading && (
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] text-sky-300 font-medium">
            <Loader2 className="h-3 w-3 animate-spin shrink-0" />
            <span>{formatVoiceProgressLine(downloadProgress)}</span>
          </div>
          {downloadProgress?.percent != null && (
            <div className="h-1 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-sky-400 transition-all duration-200"
                style={{ width: `${downloadProgress.percent}%` }}
              />
            </div>
          )}
        </div>
      )}

      {downloadError && !isDownloading && (
        <div className="flex items-center gap-1.5 text-[11px] text-rose-300 font-medium">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{downloadError}</span>
        </div>
      )}
    </div>
  );
};

/**
 * Voice Selector Dropdown
 */
export const AgentVoiceSelector: React.FC<{
  agent: 'byte' | 'kreylis';
  userVoice: UserVoiceSelection;
  onChange: (voice: UserVoiceSelection) => void;
  isHdEnabled: boolean;
  aiVoiceState?: AiVoiceSwitchState;
  onToggleHd: (enabled: boolean) => void;
  className?: string;
}> = ({
  agent,
  userVoice,
  onChange,
  isHdEnabled,
  aiVoiceState,
  onToggleHd,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);

  const selectedLabel =
    userVoice === 'auto'
      ? 'Auto (Mood-Adaptive)'
      : ENGLISH_VOICE_CATALOG.find((v) => v.id === userVoice)?.name || 'Default';

  const statusText =
    aiVoiceState === 'downloading'
      ? 'Downloading'
      : aiVoiceState === 'on' || isHdEnabled
      ? 'On'
      : 'Off';

  return (
    <div className={`relative inline-block text-left ${className}`}>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800/90 px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-slate-600 hover:bg-slate-700/90 transition-all cursor-pointer"
        >
          <Volume2 className="h-3.5 w-3.5 text-indigo-400" />
          <span className="max-w-[115px] truncate">{selectedLabel}</span>
          <ChevronDown className="h-3 w-3 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={() => onToggleHd(!isHdEnabled && aiVoiceState !== 'downloading')}
          title="Toggle AI voice"
          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-all cursor-pointer ${
            aiVoiceState === 'downloading'
              ? 'bg-sky-500/20 border-sky-400/40 text-sky-300'
              : isHdEnabled
              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
              : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300 hover:bg-indigo-500/25'
          }`}
        >
          AI voice: {statusText}
        </button>
      </div>

      {isOpen && (
        <div className="absolute right-0 z-50 mt-1 w-56 rounded-xl border border-slate-700 bg-slate-900/95 p-1.5 shadow-2xl backdrop-blur-lg">
          <div className="px-2 py-1 border-b border-slate-800 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {agent === 'kreylis' ? 'Kreylis' : 'Byte'} Voice Style
          </div>

          <button
            type="button"
            onClick={() => {
              onChange('auto');
              setIsOpen(false);
            }}
            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-left cursor-pointer ${
              userVoice === 'auto'
                ? 'bg-indigo-600 text-white font-medium'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <span>Auto (Mood-Adaptive)</span>
            {userVoice === 'auto' && <Check className="h-3.5 w-3.5" />}
          </button>

          <div className="my-1 border-t border-slate-800" />

          {ENGLISH_VOICE_CATALOG.map((voice) => (
            <button
              key={voice.id}
              type="button"
              onClick={() => {
                onChange(voice.id);
                setIsOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-left cursor-pointer ${
                userVoice === voice.id
                  ? 'bg-indigo-600 text-white font-medium'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <div>
                <div className="font-medium">{voice.name}</div>
                <div className="text-[10px] opacity-75">{voice.description}</div>
              </div>
              {userVoice === voice.id && <Check className="h-3.5 w-3.5 shrink-0 ml-2" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

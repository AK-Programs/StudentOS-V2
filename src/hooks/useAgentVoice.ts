/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * useAgentVoice Hook & UI Components
 * - Manages Phonon-TTS, GraphonSTT / Web Speech, Web Audio streaming, barge-in cancellation
 * - 0 MB default browser voice with dynamic Opt-In Neural Upgrade prompt card
 * - Real-time visualizer amplitude for Byte & Kreylis avatar orbs
 * - User voice selector (Auto Mood-Adaptive or fixed English voice)
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  agentVoiceService,
  ENGLISH_VOICE_CATALOG,
  parseMoodAndCleanText,
  type AgentVoiceMood,
  type PhononVoiceId,
  type UserVoiceSelection,
} from '../lib/agentVoiceService';
import { Sparkles, Volume2, VolumeX, Mic, MicOff, Check, ChevronDown } from 'lucide-react';

export interface UseAgentVoiceOptions {
  agent: 'byte' | 'kreylis';
  onTranscript?: (transcript: string) => void;
}

export function useAgentVoice({ agent, onTranscript }: UseAgentVoiceOptions) {
  const [isSpeaking, setIsSpeaking] = useState(agentVoiceService.getIsSpeaking());
  const [audioLevel, setAudioLevel] = useState(agentVoiceService.getAudioLevel());
  const [isMuted, setIsMuted] = useState(agentVoiceService.isMuted());
  const [isHdEnabled, setIsHdEnabled] = useState(agentVoiceService.isHdVoiceEnabled());
  const [isModelLoading, setIsModelLoading] = useState(agentVoiceService.isModelLoading());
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

  const setHdVoice = useCallback((enabled: boolean) => {
    agentVoiceService.setHdVoiceEnabled(enabled);
  }, []);

  const acceptUpgrade = useCallback(() => {
    agentVoiceService.setOptInChoice('accepted');
    setShowUpgradePrompt(false);
  }, []);

  const declineUpgrade = useCallback(() => {
    agentVoiceService.setOptInChoice('declined');
    setShowUpgradePrompt(false);
  }, []);

  // Barge-in stop
  const stop = useCallback(() => {
    agentVoiceService.stop();
  }, []);

  // Speak with opt-in prompt check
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

      // Check if user has seen the opt-in prompt before
      const optInChoice = agentVoiceService.getOptInChoice();
      if (!optInChoice) {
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
    // 1. Immediately abort active TTS speech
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
 * Opt-In Neural Upgrade Prompt Card
 * Displayed cleanly inside Byte or Kreylis agent panels when voice response triggers
 */
export const VoiceUpgradePromptCard: React.FC<{
  agentName: 'Byte' | 'Kreylis';
  onAccept: () => void;
  onDecline: () => void;
  className?: string;
}> = ({ agentName, onAccept, onDecline, className = '' }) => {
  return (
    <div
      className={`rounded-2xl border border-indigo-500/30 bg-slate-900/95 p-4 shadow-xl backdrop-blur-md transition-all ${className}`}
      role="alert"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-400">
          <Sparkles className="h-5 w-5" />
        </div>
        <div className="flex-1 min-w-0">
          <h4 className="text-sm font-semibold text-white">
            Do you want to make {agentName}&apos;s voice better?
          </h4>
          <p className="mt-0.5 text-xs text-slate-300">
            Let me download the high-definition neural voice model for natural, expressive speech.
          </p>

          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={onAccept}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-500 active:scale-95 transition-all"
            >
              <Check className="h-3.5 w-3.5" />
              Yes, download HD voice
            </button>
            <button
              type="button"
              onClick={onDecline}
              className="rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-700/80 hover:text-white transition-all"
            >
              No, keep default
            </button>
          </div>

          <p className="mt-2.5 text-[11px] leading-relaxed text-slate-400/90 italic">
            The voice model will only be downloaded inside the website&apos;s browser cache — it will
            not affect or clutter your device storage files.
          </p>
        </div>
      </div>
    </div>
  );
};

/**
 * Voice Selector Dropdown / Pill
 */
export const AgentVoiceSelector: React.FC<{
  agent: 'byte' | 'kreylis';
  userVoice: UserVoiceSelection;
  onChange: (voice: UserVoiceSelection) => void;
  isHdEnabled: boolean;
  onToggleHd: (enabled: boolean) => void;
  className?: string;
}> = ({ agent, userVoice, onChange, isHdEnabled, onToggleHd, className = '' }) => {
  const [isOpen, setIsOpen] = useState(false);

  const selectedLabel =
    userVoice === 'auto'
      ? 'Auto (Mood-Adaptive)'
      : ENGLISH_VOICE_CATALOG.find((v) => v.id === userVoice)?.name || 'Default';

  return (
    <div className={`relative inline-block text-left ${className}`}>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800/90 px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-slate-600 hover:bg-slate-700/90 transition-all"
        >
          <Volume2 className="h-3.5 w-3.5 text-indigo-400" />
          <span className="max-w-[130px] truncate">{selectedLabel}</span>
          <ChevronDown className="h-3 w-3 text-slate-400" />
        </button>

        {!isHdEnabled && (
          <button
            type="button"
            onClick={() => onToggleHd(true)}
            title="Switch to HD Neural Voice (Phonon)"
            className="rounded-full bg-indigo-500/15 border border-indigo-500/30 px-2 py-0.5 text-[10px] font-semibold text-indigo-300 hover:bg-indigo-500/25 transition-all"
          >
            Upgrade to HD Voice
          </button>
        )}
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
            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-left ${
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
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-left ${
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

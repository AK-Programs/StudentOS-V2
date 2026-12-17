/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Sound Service — Comprehensive Audio & Tactile Audio Engine
 * Supports Pixabay Audio Suite with Web Audio API synthesis fallback,
 * category toggling, persistence, and profile sync.
 */

export interface SoundCategoryPreferences {
  ui: boolean;
  progression: boolean;
  chat: boolean;
  notifications: boolean;
  achievements: boolean;
  gameplay: boolean;
  timer: boolean;
  appear: boolean;
}

export interface SoundPreferencesSnapshot {
  muted: boolean;
  volume: number;
  enabled: boolean;
  flashcardSoundEnabled: boolean;
  categories: SoundCategoryPreferences;
}

export interface PixabaySoundMeta {
  id: string;
  name: string;
  category: keyof SoundCategoryPreferences;
  description: string;
  file: string;
  sourcePage: string;
}

export const PIXABAY_SOUND_CATALOG: Record<string, PixabaySoundMeta> = {
  buttonClick: {
    id: 'pixabay-289742',
    name: 'Tactile Button Click',
    category: 'ui',
    description: 'Crisp mechanical tactile feedback for button interactions and switches.',
    file: '/sounds/button-click-289742.mp3',
    sourcePage: 'https://pixabay.com/sound-effects/button-click-289742/',
  },
  appearSound: {
    id: 'pixabay-8367',
    name: 'Modal & Card Transition',
    category: 'appear',
    description: 'Smooth ethereal swoosh cue on opening dialogs, panels, and drawer menus.',
    file: '/sounds/transitions-appear-sound-effect-short-8367.wav',
    sourcePage: 'https://pixabay.com/sound-effects/transitions-appear-sound-effect-short-8367/',
  },
  correctAnswer: {
    id: 'pixabay-6033',
    name: 'Correct Answer Chime',
    category: 'gameplay',
    description: 'Bright harmonic positive chime when answering correctly in quizzes and flashcards.',
    file: '/sounds/game-elements-correct-6033.wav',
    sourcePage: 'https://pixabay.com/sound-effects/game-elements-correct-6033/',
  },
  levelUp: {
    id: 'pixabay-402152',
    name: 'Level Up & Milestone Fanfare',
    category: 'progression',
    description: 'Triumphant multi-tone progression fanfare on ranking up or completing exams.',
    file: '/sounds/level-up-08-402152.wav',
    sourcePage: 'https://pixabay.com/sound-effects/level-up-08-402152/',
  },
  achievementUnlocked: {
    id: 'pixabay-203875',
    name: 'Achievement Unlocked',
    category: 'achievements',
    description: 'Celebratory sparkle shimmer for earning badges, milestones, and winter gifts.',
    file: '/sounds/achievement-unlocked-2-203875.wav',
    sourcePage: 'https://pixabay.com/sound-effects/achievement-unlocked-2-203875/',
  },
  newNotification: {
    id: 'pixabay-485898',
    name: 'System Notification Alert',
    category: 'notifications',
    description: 'Subtle clean two-tone chime for announcements and campus system alerts.',
    file: '/sounds/new-notification-037-485898.wav',
    sourcePage: 'https://pixabay.com/sound-effects/new-notification-037-485898/',
  },
  liveChat: {
    id: 'pixabay-353605',
    name: 'Live Chat Message Received',
    category: 'chat',
    description: 'Gentle bubble pop sound for incoming direct messages and campus chat channels.',
    file: '/sounds/live-chat-353605.wav',
    sourcePage: 'https://pixabay.com/sound-effects/live-chat-353605/',
  },
  timerAlert: {
    id: 'pixabay-242596',
    name: 'Focus Timer & Digital Alert',
    category: 'timer',
    description: 'Crisp digital reminder tone for study timer countdowns and active pomodoro sessions.',
    file: '/sounds/notification-sound-short-digital-notification-alert-242596.wav',
    sourcePage: 'https://pixabay.com/sound-effects/notification-sound-short-digital-notification-alert-242596/',
  },
};

const STORAGE_KEY = 'veylentra_sound_preferences_v2';

class SoundService {
  private prefs: SoundPreferencesSnapshot = {
    muted: false,
    volume: 0.65,
    enabled: true,
    flashcardSoundEnabled: true,
    categories: {
      ui: true,
      progression: true,
      chat: true,
      notifications: true,
      achievements: true,
      gameplay: true,
      timer: true,
      appear: true,
    },
  };

  private audioCtx: AudioContext | null = null;
  private audioCache = new Map<string, HTMLAudioElement>();

  constructor() {
    this.loadFromStorage();
  }

  private loadFromStorage() {
    if (typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        this.prefs = {
          ...this.prefs,
          ...parsed,
          categories: { ...this.prefs.categories, ...(parsed.categories || {}) },
        };
      }
    } catch (_) {}
  }

  private saveToStorage() {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.prefs));
      window.dispatchEvent(
        new CustomEvent('studentos-sound-pref-changed', { detail: this.getPreferences() })
      );
    } catch (_) {}
  }

  public getPreferences(): SoundPreferencesSnapshot {
    return JSON.parse(JSON.stringify(this.prefs));
  }

  public getVolume(): number {
    return this.prefs.volume;
  }

  public setVolume(vol: number) {
    this.prefs.volume = Math.max(0, Math.min(1, vol));
    this.saveToStorage();
  }

  public isEnabled(): boolean {
    return this.prefs.enabled && !this.prefs.muted;
  }

  public setEnabled(val: boolean) {
    this.prefs.enabled = val;
    this.saveToStorage();
  }

  public isFlashcardSoundEnabled(): boolean {
    return this.prefs.flashcardSoundEnabled && this.isEnabled();
  }

  public setFlashcardSoundEnabled(val: boolean) {
    this.prefs.flashcardSoundEnabled = val;
    this.saveToStorage();
  }

  public toggleMute(): boolean {
    this.prefs.muted = !this.prefs.muted;
    this.saveToStorage();
    return this.prefs.muted;
  }

  public getMuted(): boolean {
    return Boolean(this.prefs.muted);
  }

  public setCategoryEnabled(cat: keyof SoundCategoryPreferences, enabled: boolean) {
    this.prefs.categories[cat] = enabled;
    this.saveToStorage();
  }

  public syncWithUserProfile(user: any) {
    if (!user) return;
    if (typeof user.soundVolume === 'number') {
      this.prefs.volume = Math.max(0, Math.min(1, user.soundVolume));
    }
    if (typeof user.soundEnabled === 'boolean') {
      this.prefs.enabled = user.soundEnabled;
    }
    if (typeof user.flashcardSoundEnabled === 'boolean') {
      this.prefs.flashcardSoundEnabled = user.flashcardSoundEnabled;
    }
    this.saveToStorage();
  }

  private getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioContextClass) {
        this.audioCtx = new AudioContextClass();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  private playLocalAudio(filePath: string, category: keyof SoundCategoryPreferences): boolean {
    if (!this.isEnabled() || !this.prefs.categories[category]) {
      return false;
    }
    try {
      let audio = this.audioCache.get(filePath);
      if (!audio) {
        audio = new Audio(filePath);
        audio.preload = 'auto';
        this.audioCache.set(filePath, audio);
      } else {
        audio.currentTime = 0;
      }
      audio.volume = Math.max(0, Math.min(1, this.prefs.volume));
      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          // Fallback handled by synthesis
        });
      }
      return true;
    } catch {
      return false;
    }
  }

  public playTone(frequency: number = 600, type: OscillatorType = 'sine', durationSec: number = 0.05) {
    if (!this.isEnabled()) return;
    try {
      const ctx = this.getAudioContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, ctx.currentTime);
      const effectiveVol = Math.max(0.001, this.prefs.volume * 0.15);
      gain.gain.setValueAtTime(effectiveVol, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + durationSec);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + durationSec);
    } catch (_) {}
  }

  public playButtonClick() {
    if (!this.isEnabled() || !this.prefs.categories.ui) return;
    const played = this.playLocalAudio('/sounds/button-click-289742.mp3', 'ui');
    if (!played) {
      this.playTone(620, 'sine', 0.04);
    }
  }

  public playToggle(nextVal?: boolean) {
    if (!this.isEnabled() || !this.prefs.categories.ui) return;
    this.playTone(nextVal ? 740 : 480, 'triangle', 0.05);
  }

  public playAppearSound() {
    if (!this.isEnabled() || !this.prefs.categories.appear) return;
    const played = this.playLocalAudio('/sounds/transitions-appear-sound-effect-short-8367.wav', 'appear');
    if (!played) {
      this.playTone(440, 'sine', 0.1);
    }
  }

  public playCorrectAnswer() {
    if (!this.isEnabled() || !this.prefs.categories.gameplay) return;
    const played = this.playLocalAudio('/sounds/game-elements-correct-6033.wav', 'gameplay');
    if (!played) {
      this.playTone(880, 'sine', 0.12);
    }
  }

  public playSuccessSound() {
    this.playCorrectAnswer();
  }

  public playSuccess() {
    this.playCorrectAnswer();
  }

  public playLevelUp() {
    if (!this.isEnabled() || !this.prefs.categories.progression) return;
    const played = this.playLocalAudio('/sounds/level-up-08-402152.wav', 'progression');
    if (!played) {
      this.playTone(523.25, 'triangle', 0.1);
      setTimeout(() => this.playTone(659.25, 'triangle', 0.1), 80);
      setTimeout(() => this.playTone(783.99, 'triangle', 0.2), 160);
    }
  }

  public playAchievementUnlocked() {
    if (!this.isEnabled() || !this.prefs.categories.achievements) return;
    const played = this.playLocalAudio('/sounds/achievement-unlocked-2-203875.wav', 'achievements');
    if (!played) {
      this.playTone(659.25, 'sine', 0.1);
      setTimeout(() => this.playTone(830.61, 'sine', 0.15), 100);
      setTimeout(() => this.playTone(987.77, 'sine', 0.25), 220);
    }
  }

  public playAchievementSound() {
    this.playAchievementUnlocked();
  }

  public playTimerAlarm() {
    if (!this.isEnabled() || !this.prefs.categories.timer) return;
    const played = this.playLocalAudio('/sounds/notification-sound-short-digital-notification-alert-242596.wav', 'timer');
    if (!played) {
      this.playTone(800, 'square', 0.1);
      setTimeout(() => this.playTone(800, 'square', 0.1), 150);
    }
  }

  public playShortDigitalAlert() {
    if (!this.isEnabled() || !this.prefs.categories.notifications) return;
    const played = this.playLocalAudio('/sounds/new-notification-037-485898.wav', 'notifications');
    if (!played) {
      this.playTone(700, 'sine', 0.08);
    }
  }

  public playFlashcardReveal() {
    if (!this.isFlashcardSoundEnabled()) return;
    this.playTone(450, 'sine', 0.06);
  }

  public playFlashcardKnowIt(score: number = 3) {
    if (!this.isFlashcardSoundEnabled()) return;
    const baseFreq = 440 + score * 80;
    this.playTone(baseFreq, 'sine', 0.08);
  }

  public testSound(key: string) {
    const meta = PIXABAY_SOUND_CATALOG[key];
    if (!meta) return;
    try {
      const audio = new Audio(meta.file);
      audio.volume = Math.max(0, Math.min(1, this.prefs.volume));
      audio.play().catch(() => {
        this.playTone(600, 'sine', 0.15);
      });
    } catch {
      this.playTone(600, 'sine', 0.15);
    }
  }
}

export const soundService = new SoundService();
export default soundService;

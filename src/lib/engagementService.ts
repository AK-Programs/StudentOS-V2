/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra Attention, Engagement & Retention System 2.0 Client Service
 * - Connects to server-authoritative /api/engagement/* endpoints
 * - Synchronizes streak states, verified recovery, role-aware missions, weekly progress & policies
 * - Provides per-user deduplicated celebration dispatchers for Level-Up & Regular Badges
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  EngagementOverview,
  EngagementPolicyConfig,
  SmartReturnContext,
  UserProfile,
} from '../types';
import { buildAuthHeadersForUser } from './featureAccessService';
import { BadgeDefinition, LevelDefinition, calculateLevelInfo } from './gamification';
import { awardServerActionXp } from './winterFestivalService';

export const ENGAGEMENT_UPDATED_EVENT = 'veylentra-engagement-updated';
export const LEVEL_UP_EVENT = 'veylentra-level-up';
export const REGULAR_BADGE_UNLOCKED_EVENT = 'veylentra-regular-badge-unlocked';
export const STREAK_RECOVERED_EVENT = 'studentos-streak-recovered';

export interface StreakRecoveryCelebrationPayload {
  userId: string;
  restoredFrom: number;
  newStreak: number;
  xpRewarded: number;
  activityType?: string;
  role: string;
  timestamp: string;
}

export interface LevelUpCelebrationPayload {
  userId: string;
  previousLevel: number;
  newLevel: number;
  levelTitle: string;
  icon: string;
  color: string;
  totalXp: number;
  xpToNext: number | null;
  perks: string[];
  timestamp: string;
}

export interface RegularBadgeUnlockPayload {
  userId: string;
  badge: BadgeDefinition;
  earnedAt: string;
}

export interface CachedStreakSnapshot {
  currentStreak: number;
  longestStreak: number;
  streakState: 'active' | 'at_risk' | 'frozen' | 'recovery_available' | 'recovered' | 'expired';
  frozenStreakCount: number;
  lastActiveDate: string | null;
  todayDate: string;
  updatedAt: string;
}

export interface StreakDisplayInfo {
  currentStreak: number;
  longestStreak: number;
  streakState: 'active' | 'at_risk' | 'frozen' | 'recovery_available' | 'recovered' | 'expired';
  frozenStreakCount: number;
  lastActiveDate: string | null;
  missedYesterday: boolean;
  warningText: string | null;
  reasonWhenZero: string | null;
}

export function getLocalCalendarYmd(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getStreakCacheKey(userId: string): string {
  return `veylentra_streak_cache_${userId.toLowerCase()}`;
}

function diffYmdDaysLocal(fromYmd: string, toYmd: string): number {
  const f = Date.parse(`${fromYmd}T00:00:00Z`);
  const t = Date.parse(`${toYmd}T00:00:00Z`);
  if (!Number.isFinite(f) || !Number.isFinite(t)) return 0;
  return Math.round((t - f) / 86400000);
}

export function readCachedStreakSnapshot(userId?: string): CachedStreakSnapshot | null {
  if (!userId || typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(getStreakCacheKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.currentStreak !== 'number') return null;
    return parsed as CachedStreakSnapshot;
  } catch {
    return null;
  }
}

export function writeCachedStreakSnapshot(userId: string, snap: Partial<CachedStreakSnapshot>): void {
  if (!userId || typeof window === 'undefined') return;
  try {
    const prev = readCachedStreakSnapshot(userId);
    const todayDate = snap.todayDate || getLocalCalendarYmd();
    const merged: CachedStreakSnapshot = {
      currentStreak: Number(snap.currentStreak ?? prev?.currentStreak ?? 0),
      longestStreak: Math.max(
        Number(snap.longestStreak ?? prev?.longestStreak ?? 0),
        Number(snap.currentStreak ?? prev?.currentStreak ?? 0)
      ),
      streakState: (snap.streakState || prev?.streakState || 'active') as CachedStreakSnapshot['streakState'],
      frozenStreakCount: Number(snap.frozenStreakCount ?? prev?.frozenStreakCount ?? 0),
      lastActiveDate: snap.lastActiveDate !== undefined ? snap.lastActiveDate : (prev?.lastActiveDate ?? null),
      todayDate,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(getStreakCacheKey(userId), JSON.stringify(merged));
  } catch {}
}

export function resolvePersistedStreakForUser(
  uid?: string,
  email?: string
): {
  streakDays: number;
  longestStreak: number;
  streakState: CachedStreakSnapshot['streakState'];
  lastActiveDate?: string;
} {
  if (typeof window === 'undefined') {
    return { streakDays: 0, longestStreak: 0, streakState: 'active' };
  }
  const candidates = [uid, email].filter((v): v is string => Boolean(v && v.trim()));
  for (const id of candidates) {
    const snap = readCachedStreakSnapshot(id);
    if (snap) {
      return {
        streakDays: snap.currentStreak,
        longestStreak: snap.longestStreak,
        streakState: snap.streakState,
        lastActiveDate: snap.lastActiveDate || undefined,
      };
    }
  }
  for (const id of candidates) {
    try {
      const raw = localStorage.getItem(`s_os_profile_store_${id.toLowerCase()}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.streakDays === 'number') {
          return {
            streakDays: Number(parsed.streakDays || 0),
            longestStreak: Number(parsed.longestStreak ?? parsed.streakDays ?? 0),
            streakState: (parsed.streakState || 'active') as CachedStreakSnapshot['streakState'],
            lastActiveDate: parsed.lastActiveDate || undefined,
          };
        }
      }
    } catch {}
  }
  return { streakDays: 0, longestStreak: 0, streakState: 'active' };
}

export function getStreakDisplayInfo(
  overview: EngagementOverview | null | undefined,
  currentUser: Partial<UserProfile> | null | undefined
): StreakDisplayInfo {
  const uid = currentUser?.uid || (currentUser as any)?.id || currentUser?.email || '';
  const cached = uid ? readCachedStreakSnapshot(uid) : null;
  const overviewBelongsToUser = Boolean(
    overview && (!overview.userId || !uid || overview.userId === uid)
  );
  const serverStreak = overviewBelongsToUser ? overview?.streak : undefined;
  const todayDate = serverStreak?.todayDate || getLocalCalendarYmd();

  let currentStreak = serverStreak?.currentStreak ?? cached?.currentStreak ?? Number(currentUser?.streakDays ?? 0);
  let longestStreak = Math.max(
    serverStreak?.longestStreak ?? cached?.longestStreak ?? Number(currentUser?.longestStreak ?? 0),
    currentStreak
  );
  let streakState: StreakDisplayInfo['streakState'] = (
    serverStreak?.streakState ||
    cached?.streakState ||
    (currentUser?.streakState as StreakDisplayInfo['streakState']) ||
    'active'
  );
  let frozenStreakCount = serverStreak?.frozenStreakCount ?? cached?.frozenStreakCount ?? Number(currentUser?.frozenStreakCount ?? 0);
  const lastActiveDate = serverStreak?.lastActiveDate ?? cached?.lastActiveDate ?? currentUser?.lastActiveDate ?? null;

  if (!serverStreak && lastActiveDate) {
    const gap = diffYmdDaysLocal(lastActiveDate, todayDate);
    if (gap === 1 && currentStreak > 0 && streakState === 'active') {
      streakState = 'at_risk';
    } else if (gap === 2 && (currentStreak > 0 || frozenStreakCount > 0)) {
      frozenStreakCount = Math.max(frozenStreakCount, currentStreak);
      streakState = 'recovery_available';
    } else if (gap > 3 && currentStreak > 0 && streakState !== 'recovered') {
      longestStreak = Math.max(longestStreak, currentStreak);
      currentStreak = 0;
      frozenStreakCount = 0;
      streakState = 'expired';
    }
  }

  const missedYesterday = Boolean(
    streakState === 'at_risk' ||
    streakState === 'recovery_available' ||
    streakState === 'frozen' ||
    (lastActiveDate &&
      diffYmdDaysLocal(lastActiveDate, todayDate) >= 1 &&
      (currentStreak > 0 || frozenStreakCount > 0) &&
      streakState !== 'expired')
  );

  const warningText = missedYesterday
    ? 'Complete one task today or the streak ends.'
    : null;

  let reasonWhenZero: string | null = null;
  if (currentStreak <= 0) {
    if (frozenStreakCount > 0 || streakState === 'recovery_available' || streakState === 'frozen') {
      reasonWhenZero = 'Paused after missed day — complete 1 task today to save it';
    } else if (streakState === 'expired') {
      reasonWhenZero = 'Streak ended after missed day — complete 1 task to restart';
    } else if (lastActiveDate) {
      reasonWhenZero = 'Streak reset — complete 1 task today to restart';
    } else {
      reasonWhenZero = 'No task finished yet — complete 1 task today to start';
    }
  }

  return {
    currentStreak,
    longestStreak,
    streakState,
    frozenStreakCount,
    lastActiveDate,
    missedYesterday,
    warningText,
    reasonWhenZero,
  };
}

export function dispatchEngagementUpdate(userId?: string, streak?: any) {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(ENGAGEMENT_UPDATED_EVENT, { detail: { userId, streak } }));
  }
}

function getSeenLevelKey(userId: string): string {
  return `veylentra_seen_level_v2_${userId}`;
}

function getSeenBadgesKey(userId: string): string {
  return `veylentra_seen_badges_v2_${userId}`;
}

const memorySeenLevel = new Map<string, number>();
const memorySeenBadges = new Map<string, Set<string>>();

export function seedCelebrationBaseline(userId: string, currentLevel: number, earnedBadgeIds: string[]) {
  if (!userId) return;
  const prevMemLvl = memorySeenLevel.get(userId) || 0;
  memorySeenLevel.set(userId, Math.max(1, prevMemLvl, currentLevel));
  const memSet = memorySeenBadges.get(userId) || new Set<string>();
  earnedBadgeIds.forEach((id) => memSet.add(id));
  memorySeenBadges.set(userId, memSet);

  if (typeof window === 'undefined') return;
  try {
    const levelKey = getSeenLevelKey(userId);
    const existingLvl = Number(localStorage.getItem(levelKey) || 0);
    if (currentLevel > existingLvl || !localStorage.getItem(levelKey)) {
      localStorage.setItem(levelKey, String(Math.max(1, currentLevel)));
    }
    const badgesKey = getSeenBadgesKey(userId);
    const existingRaw = localStorage.getItem(badgesKey);
    const existingSet = new Set<string>(existingRaw ? JSON.parse(existingRaw) : []);
    earnedBadgeIds.forEach((id) => existingSet.add(id));
    localStorage.setItem(badgesKey, JSON.stringify(Array.from(existingSet)));
  } catch (_) {}
}

export function dispatchLevelUpIfNew(
  userId: string,
  prevLevel: number,
  newLevelDef: LevelDefinition,
  totalXp: number
): boolean {
  if (!userId) return false;
  let seenLevel = memorySeenLevel.get(userId) || prevLevel || 1;
  if (typeof window !== 'undefined') {
    try {
      const levelKey = getSeenLevelKey(userId);
      const stored = localStorage.getItem(levelKey);
      if (stored) seenLevel = Math.max(seenLevel, Number(stored));
    } catch (_) {}
  }
  if (newLevelDef.level <= seenLevel) return false;

  memorySeenLevel.set(userId, newLevelDef.level);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(getSeenLevelKey(userId), String(newLevelDef.level));
    } catch (_) {}
    const lvlInfo = calculateLevelInfo(totalXp);
    const perks: string[] = [
      `Unlocked Level ${newLevelDef.level} Scholar Rank: ${newLevelDef.title}`,
      'Leaderboard standing & profile rank upgraded',
    ];
    if (newLevelDef.level >= 5) perks.push('Eligible for Senior Academic & Challenge Milestones');

    const detail: LevelUpCelebrationPayload = {
      userId,
      previousLevel: prevLevel,
      newLevel: newLevelDef.level,
      levelTitle: newLevelDef.title,
      icon: newLevelDef.icon,
      color: newLevelDef.color,
      totalXp,
      xpToNext: lvlInfo.next ? lvlInfo.xpRequiredForNext : null,
      perks,
      timestamp: new Date().toISOString(),
    };
    window.dispatchEvent(new CustomEvent(LEVEL_UP_EVENT, { detail }));
  }
  return true;
}

export function dispatchRegularBadgesIfNew(userId: string, badges: BadgeDefinition[]): boolean {
  if (!userId || !Array.isArray(badges) || badges.length === 0) return false;
  const memSet = memorySeenBadges.get(userId) || new Set<string>();
  const seenSet = new Set<string>(memSet);

  if (typeof window !== 'undefined') {
    try {
      const badgesKey = getSeenBadgesKey(userId);
      const existingRaw = localStorage.getItem(badgesKey);
      const parsed: string[] = existingRaw ? JSON.parse(existingRaw) : [];
      parsed.forEach((id) => seenSet.add(id));
    } catch (_) {}
  }

  const toCelebrate: BadgeDefinition[] = [];
  for (const badge of badges) {
    if (!seenSet.has(badge.id)) {
      seenSet.add(badge.id);
      toCelebrate.push(badge);
    }
  }
  memorySeenBadges.set(userId, seenSet);

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(getSeenBadgesKey(userId), JSON.stringify(Array.from(seenSet)));
      toCelebrate.forEach((badge) => {
        const detail: RegularBadgeUnlockPayload = {
          userId,
          badge,
          earnedAt: new Date().toISOString(),
        };
        window.dispatchEvent(new CustomEvent(REGULAR_BADGE_UNLOCKED_EVENT, { detail }));
      });
    } catch (_) {}
  }
  return toCelebrate.length > 0;
}

export async function fetchEngagementOverview(
  user: Partial<UserProfile> | null | undefined,
  effectiveRole?: string
): Promise<EngagementOverview | null> {
  const userId = user?.uid || (user as any)?.id;
  if (!userId) return null;
  const role = (effectiveRole || user?.role || 'student').toLowerCase();

  try {
    const headers = await buildAuthHeadersForUser({ ...user, role: role as any });
    const params = new URLSearchParams({ userId, role });
    const res = await fetch(`/api/engagement/overview?${params.toString()}`, { headers });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data?.success && data.overview) {
        const ov = data.overview as EngagementOverview;
        const cached = readCachedStreakSnapshot(userId);
        const localToday = getLocalCalendarYmd();
        if (
          cached &&
          (cached.lastActiveDate === ov.streak?.todayDate || cached.lastActiveDate === localToday) &&
          cached.currentStreak > (ov.streak?.currentStreak ?? 0)
        ) {
          ov.streak.currentStreak = cached.currentStreak;
          ov.streak.longestStreak = Math.max(ov.streak.longestStreak || 0, cached.longestStreak);
          ov.streak.streakState = cached.streakState;
          ov.streak.lastActiveDate = cached.lastActiveDate;
        } else if (ov.streak) {
          writeCachedStreakSnapshot(userId, {
            currentStreak: ov.streak.currentStreak,
            longestStreak: ov.streak.longestStreak,
            streakState: ov.streak.streakState,
            frozenStreakCount: ov.streak.frozenStreakCount,
            lastActiveDate: ov.streak.lastActiveDate,
            todayDate: ov.streak.todayDate,
          });
        }
        return ov;
      }
    }
  } catch (_) {}
  return null;
}

export async function recordEngagementActivity(
  user: Partial<UserProfile> | null | undefined,
  effectiveRole: string,
  activityType:
    | 'flashcards'
    | 'quiz'
    | 'homework'
    | 'study_session'
    | 'attendance_mark'
    | 'grade_submission'
    | 'oversight_review'
    | 'admin_audit'
    | 'daily_checkin',
  count = 1,
  returnContext?: SmartReturnContext | null,
  eventId?: string
): Promise<{ success: boolean; streakIncremented?: boolean; streak?: any; missions?: any[]; error?: string }> {
  const userId = user?.uid || (user as any)?.id;
  if (!userId) return { success: false, error: 'Sign in required' };

  const today = getLocalCalendarYmd();
  const applyLocalFallbackIncrement = () => {
    const prev = readCachedStreakSnapshot(userId);
    const prevCount = Math.max(
      prev?.frozenStreakCount ?? 0,
      prev?.currentStreak ?? 0,
      Number(user?.frozenStreakCount ?? 0),
      Number(user?.streakDays ?? 0)
    );
    const prevLast = prev?.lastActiveDate ?? user?.lastActiveDate ?? null;
    const isAlreadyActiveToday = prevLast === today && (prev?.currentStreak ?? Number(user?.streakDays ?? 0)) > 0;
    const newStreak = isAlreadyActiveToday ? Math.max(1, prev?.currentStreak ?? Number(user?.streakDays ?? 1)) : prevCount + 1;
    const longest = Math.max(prev?.longestStreak ?? Number(user?.longestStreak ?? 0), newStreak);
    writeCachedStreakSnapshot(userId, {
      currentStreak: newStreak,
      longestStreak: longest,
      streakState: 'active',
      frozenStreakCount: 0,
      lastActiveDate: today,
      todayDate: today,
    });
    const streakObj = {
      currentStreak: newStreak,
      longestStreak: longest,
      streakState: 'active',
      frozenStreakCount: 0,
      lastActiveDate: today,
      todayDate: today,
    };
    dispatchEngagementUpdate(userId, streakObj);
    return { success: true, streakIncremented: !isAlreadyActiveToday, streak: streakObj };
  };

  try {
    const headers = await buildAuthHeadersForUser({ ...user, role: (effectiveRole || user?.role || 'student') as any });
    const res = await fetch('/api/engagement/activity', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        userId,
        role: effectiveRole || user?.role || 'student',
        activityType,
        count,
        eventId,
        returnContext,
      }),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.success) {
      if (data.streak) {
        writeCachedStreakSnapshot(userId, {
          currentStreak: data.streak.currentStreak,
          longestStreak: data.streak.longestStreak,
          streakState: data.streak.streakState,
          frozenStreakCount: data.streak.frozenStreakCount || 0,
          lastActiveDate: today,
          todayDate: today,
        });
      }
      dispatchEngagementUpdate(userId, data.streak);
      return data;
    }
    return applyLocalFallbackIncrement();
  } catch {
    return applyLocalFallbackIncrement();
  }
}

export async function recoverUserStreak(
  user: Partial<UserProfile> | null | undefined,
  activityType: string,
  verifiedCount?: number,
  effectiveRole?: string
): Promise<{
  success: boolean;
  restoredFrom?: number;
  newStreak?: number;
  xpRewarded?: number;
  error?: string;
}> {
  const userId = user?.uid || (user as any)?.id;
  if (!userId) return { success: false, error: 'Sign in required' };

  try {
    const role = effectiveRole || user?.role || 'student';
    const headers = await buildAuthHeadersForUser({ ...user, role: role as any });
    const res = await fetch('/api/engagement/streak/recover', {
      method: 'POST',
      headers,
      body: JSON.stringify({ userId, activityType, verifiedCount, role }),
    });
    const data = await res.json().catch(() => ({ success: false, error: 'Failed to process recovery' }));
    if (
      res.ok &&
      data?.success === true &&
      typeof data.restoredFrom === 'number' &&
      data.restoredFrom > 0 &&
      typeof data.newStreak === 'number' &&
      data.newStreak > 0
    ) {
      const todayKey = new Date().toISOString().split('T')[0];
      void awardServerActionXp(user, 'streak_recovery', `recovery_${userId}_${todayKey}`).then(() => {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('studentos-gamification-updated'));
        }
      });
      dispatchEngagementUpdate(userId);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('studentos-gamification-updated'));
        window.dispatchEvent(
          new CustomEvent(STREAK_RECOVERED_EVENT, {
            detail: {
              userId,
              restoredFrom: data.restoredFrom,
              newStreak: data.newStreak,
              xpRewarded: data.xpRewarded || 35,
              activityType,
              role,
              timestamp: new Date().toISOString(),
            } as StreakRecoveryCelebrationPayload,
          })
        );
      }
      return data;
    }
    return { success: false, error: data?.error || 'Recovery eligibility check failed' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error' };
  }
}

export async function claimEngagementMission(
  user: Partial<UserProfile> | null | undefined,
  effectiveRole: string,
  missionId: string
): Promise<{ success: boolean; xpAwarded?: number; error?: string }> {
  const userId = user?.uid || (user as any)?.id;
  if (!userId || !missionId) return { success: false, error: 'Missing mission or user ID' };

  try {
    const headers = await buildAuthHeadersForUser({ ...user, role: (effectiveRole || user?.role || 'student') as any });
    const res = await fetch('/api/engagement/missions/claim', {
      method: 'POST',
      headers,
      body: JSON.stringify({ userId, role: effectiveRole || user?.role || 'student', missionId }),
    });
    const data = await res.json().catch(() => ({ success: false, error: 'Claim failed' }));
    if (res.ok && data?.success) {
      const actionKey = data.actionKey || 'daily_mission_complete';
      const itemKey = `${missionId}:${data.periodKey || new Date().toISOString().split('T')[0]}`;
      void awardServerActionXp(user, actionKey, itemKey).then(() => {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('studentos-gamification-updated'));
        }
      });
      dispatchEngagementUpdate(userId);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('studentos-gamification-updated'));
      }
      return data;
    }
    return { success: false, error: data?.error || 'Unable to claim mission reward' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error' };
  }
}

export async function fetchEngagementPolicyConfig(): Promise<EngagementPolicyConfig | null> {
  try {
    const res = await fetch('/api/engagement/config');
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    return data?.success && data.config ? (data.config as EngagementPolicyConfig) : null;
  } catch {
    return null;
  }
}

export async function updateEngagementPolicyConfig(
  user: Partial<UserProfile>,
  patch: Partial<EngagementPolicyConfig>
): Promise<{ success: boolean; config?: EngagementPolicyConfig; error?: string }> {
  try {
    const headers = await buildAuthHeadersForUser(user);
    const res = await fetch('/api/engagement/config', {
      method: 'POST',
      headers,
      body: JSON.stringify({ config: patch }),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.success) {
      dispatchEngagementUpdate();
      return { success: true, config: data.config };
    }
    return { success: false, error: data?.error || 'Failed to save policy configuration' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error' };
  }
}

export async function fetchEngagementAuditLogs(
  user: Partial<UserProfile>
): Promise<Array<{
  id: string;
  actorUserId: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  summary: string;
  createdAt: string;
}>> {
  try {
    const headers = await buildAuthHeadersForUser(user);
    const res = await fetch('/api/engagement/audit', { headers });
    if (!res.ok) return [];
    const data = await res.json().catch(() => null);
    return data?.success && Array.isArray(data.logs) ? data.logs : [];
  } catch {
    return [];
  }
}

export function useEngagementOverview(
  currentUser: UserProfile | null | undefined,
  effectiveRole?: string
) {
  const userId = currentUser?.uid || '';
  const role = (effectiveRole || currentUser?.role || 'student').toLowerCase();
  const [overviewEntry, setOverviewEntry] = useState<{
    userId: string;
    data: EngagementOverview;
  } | null>(null);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(userId));
  const requestCounterRef = useRef(0);
  const latestUserRef = useRef(currentUser);
  latestUserRef.current = currentUser;

  const refresh = useCallback(async () => {
    const activeUid = userId;
    if (!activeUid) {
      requestCounterRef.current += 1;
      setOverviewEntry(null);
      setLoadedUserId(null);
      setLoading(false);
      return;
    }
    const reqId = ++requestCounterRef.current;
    setLoading(true);
    const result = await fetchEngagementOverview(latestUserRef.current, role);
    if (reqId !== requestCounterRef.current) return;
    if (result && (!result.userId || result.userId === activeUid)) {
      setOverviewEntry({ userId: activeUid, data: result });
    } else {
      setOverviewEntry((prev) => (prev?.userId === activeUid ? prev : null));
    }
    setLoadedUserId(activeUid);
    setLoading(false);
  }, [userId, role]);

  useEffect(() => {
    requestCounterRef.current += 1;
    setOverviewEntry(null);
    setLoadedUserId(null);
    if (!userId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    void refresh();

    const onUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (detail?.userId && detail.userId !== userId) {
        return;
      }
      if (detail?.userId && detail.userId === userId && detail.streak) {
        setOverviewEntry((prev) =>
          prev && prev.userId === userId
            ? {
                userId,
                data: {
                  ...prev.data,
                  streak: {
                    ...prev.data.streak,
                    ...detail.streak,
                  },
                },
              }
            : prev
        );
      }
      void refresh();
    };
    window.addEventListener(ENGAGEMENT_UPDATED_EVENT, onUpdate);
    window.addEventListener('studentos-gamification-updated', onUpdate);
    window.addEventListener('studentos-profile-updated', onUpdate);
    return () => {
      window.removeEventListener(ENGAGEMENT_UPDATED_EVENT, onUpdate);
      window.removeEventListener('studentos-gamification-updated', onUpdate);
      window.removeEventListener('studentos-profile-updated', onUpdate);
    };
  }, [userId, role, refresh]);

  const overview =
    userId && overviewEntry && overviewEntry.userId === userId ? overviewEntry.data : null;
  const isSwitchingAccount = Boolean(userId && loadedUserId !== userId);

  return { overview, loading: loading || isSwitchingAccount, refresh };
}

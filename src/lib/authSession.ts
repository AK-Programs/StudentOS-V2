import { supabase } from './supabase';

const SESSION_TOKEN_STORAGE_KEY = 'veylentra_verified_session_token';

function isClientSessionTokenExpired(token: string): boolean {
  if (!token.startsWith('vy_sess_')) return false;
  try {
    const body = token.slice('vy_sess_'.length);
    const dot = body.indexOf('.');
    if (dot <= 0) return true;
    const enc = body.slice(0, dot).replace(/-/g, '+').replace(/_/g, '/');
    const padded = enc + '='.repeat((4 - (enc.length % 4)) % 4);
    const parsed = JSON.parse(atob(padded));
    if (!parsed?.uid || typeof parsed.exp !== 'number') return true;
    return parsed.exp <= Math.floor(Date.now() / 1000);
  } catch {
    return true;
  }
}

export function storeClientSessionToken(token: string | null | undefined): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = token ? token.trim() : '';
    if (clean) {
      window.sessionStorage.setItem(SESSION_TOKEN_STORAGE_KEY, clean);
      window.localStorage.setItem(SESSION_TOKEN_STORAGE_KEY, clean);
    } else {
      window.sessionStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
      window.localStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or SSR access errors
  }
}

export function getStoredClientSessionToken(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = (
      window.sessionStorage.getItem(SESSION_TOKEN_STORAGE_KEY) ||
      window.localStorage.getItem(SESSION_TOKEN_STORAGE_KEY) ||
      ''
    ).trim();
    if (!raw) return '';
    if (isClientSessionTokenExpired(raw)) {
      clearClientSessionToken();
      return '';
    }
    return raw;
  } catch {
    return '';
  }
}

export function clearClientSessionToken(): void {
  storeClientSessionToken(null);
}

async function getSupabaseJwtToken(): Promise<string> {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const jwt = sessionData?.session?.access_token;
    if (jwt) return jwt;
    const refreshed = await supabase.auth.refreshSession().catch(() => null);
    return refreshed?.data?.session?.access_token || '';
  } catch {
    return '';
  }
}

/**
 * Returns the active verified Bearer token for server API calls.
 * Prioritizes the server-minted verified session token (`vy_sess_`) when explicitly set
 * by account switch/PIN/DB sign-in so switching into Super Admin overrides stale Supabase JWTs,
 * and falls back to the active Supabase Auth session JWT.
 */
export async function getClientAuthToken(): Promise<string> {
  const verifiedToken = getStoredClientSessionToken();
  if (verifiedToken) return verifiedToken;
  return getSupabaseJwtToken();
}

/**
 * Returns authorization headers including `Authorization: Bearer ...` plus `x-supabase-auth`
 * fallback when a `vy_sess_` token is active alongside a Supabase Auth JWT, so server endpoints
 * always resolve a normal school sign-in even across cold serverless secret resets.
 */
export async function getClientAuthHeaders(extra?: Record<string, string>): Promise<Record<string, string>> {
  const verifiedToken = getStoredClientSessionToken();
  const supaJwt = await getSupabaseJwtToken();
  const primary = verifiedToken || supaJwt;
  const headers: Record<string, string> = { ...(extra || {}) };
  if (primary) {
    headers.Authorization = `Bearer ${primary}`;
  }
  if (supaJwt && supaJwt !== primary) {
    headers['x-supabase-auth'] = supaJwt;
  }
  return headers;
}

export async function exchangeVerifiedSessionToken(params: {
  mode: 'password' | 'pin' | 'switch_profile' | 'supabase_jwt';
  uid?: string;
  email?: string;
  password?: string;
  passwordHash?: string;
  pin?: string;
}): Promise<string | null> {
  try {
    const existingJwt = await getSupabaseJwtToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const currentVerified = getStoredClientSessionToken();
    if (existingJwt || currentVerified) {
      headers.Authorization = `Bearer ${currentVerified || existingJwt}`;
    }

    const res = await fetch('/api/auth/session-token', {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    });

    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    if (data?.success && typeof data.token === 'string' && data.token.trim()) {
      storeClientSessionToken(data.token.trim());
      return data.token.trim();
    }
    return null;
  } catch {
    return null;
  }
}

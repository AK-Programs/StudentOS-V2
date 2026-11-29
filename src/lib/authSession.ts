import { supabase } from './supabase';

const SESSION_TOKEN_STORAGE_KEY = 'veylentra_verified_session_token';

export function storeClientSessionToken(token: string | null | undefined): void {
  if (typeof window === 'undefined') return;
  try {
    if (token && token.trim()) {
      window.sessionStorage.setItem(SESSION_TOKEN_STORAGE_KEY, token.trim());
    } else {
      window.sessionStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or SSR access errors
  }
}

export function getStoredClientSessionToken(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (window.sessionStorage.getItem(SESSION_TOKEN_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function clearClientSessionToken(): void {
  storeClientSessionToken(null);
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

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const jwt = sessionData?.session?.access_token;
    if (jwt) return jwt;
  } catch {
    // Fall through
  }
  return '';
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
    let existingJwt = '';
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      existingJwt = sessionData?.session?.access_token || '';
    } catch {
      existingJwt = '';
    }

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

import crypto from 'crypto';

export const VEYLENTRA_SESSION_PREFIX = 'vy_sess_';
const DEFAULT_TTL_SECONDS = 60 * 60 * 24; // 24 hours

export interface ServerSessionPayload {
  uid: string;
  email: string;
  exp: number;
  iat: number;
  nonce: string;
}

function getSessionSecret(): string {
  const explicit = (
    process.env.ORION_SESSION_SECRET ||
    process.env.VEYLENTRA_SESSION_SECRET ||
    ''
  ).trim();
  if (explicit) return explicit;

  const fallbackSeed = [
    process.env.SUPABASE_SERVICE_ROLE_KEY || '',
    process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '',
    process.env.ZAI_API_KEY || '',
    process.env.GROQ_API_KEY || '',
    'veylentra-orion-hmac-v1',
  ]
    .filter(Boolean)
    .join('|');

  return crypto.createHash('sha256').update(fallbackSeed).digest('hex');
}

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

export function signServerSessionToken(params: {
  uid: string;
  email?: string;
  ttlSeconds?: number;
}): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: ServerSessionPayload = {
    uid: String(params.uid || '').trim(),
    email: String(params.email || '').toLowerCase().trim(),
    iat: nowSec,
    exp: nowSec + (params.ttlSeconds || DEFAULT_TTL_SECONDS),
    nonce: crypto.randomBytes(12).toString('hex'),
  };
  const encodedPayload = toBase64Url(JSON.stringify(payload));
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest();
  return `${VEYLENTRA_SESSION_PREFIX}${encodedPayload}.${toBase64Url(sig)}`;
}

export function verifyServerSessionToken(token: string): ServerSessionPayload | null {
  const clean = String(token || '').trim();
  if (!clean.startsWith(VEYLENTRA_SESSION_PREFIX)) return null;
  const body = clean.slice(VEYLENTRA_SESSION_PREFIX.length);
  const dotIdx = body.indexOf('.');
  if (dotIdx <= 0) return null;

  const encodedPayload = body.slice(0, dotIdx);
  const encodedSig = body.slice(dotIdx + 1);
  if (!encodedPayload || !encodedSig) return null;

  try {
    const expectedSig = crypto
      .createHmac('sha256', getSessionSecret())
      .update(encodedPayload)
      .digest();
    const providedSig = fromBase64Url(encodedSig);
    if (
      providedSig.length !== expectedSig.length ||
      !crypto.timingSafeEqual(providedSig, expectedSig)
    ) {
      return null;
    }

    const parsed = JSON.parse(fromBase64Url(encodedPayload).toString('utf8')) as ServerSessionPayload;
    if (!parsed || typeof parsed.uid !== 'string' || !parsed.uid.trim()) return null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof parsed.exp !== 'number' || parsed.exp <= nowSec) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function sha256Hex(raw: string): string {
  return crypto.createHash('sha256').update(String(raw || '')).digest('hex');
}

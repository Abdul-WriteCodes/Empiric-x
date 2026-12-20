import { NextResponse } from 'next/server';
import type { AppEnv } from './cloudflare';

export const SESSION_COOKIE = 'ex_session';
const SESSION_DAYS = 30;
// Cloudflare Workers rejects PBKDF2 above 100,000 iterations.
const PBKDF2_ITERATIONS = 100_000;
const MAX_FAILS = 5;
const THROTTLE_WINDOW_MS = 15 * 60 * 1000;

export type SessionUser = { id: string; email: string };

const enc = new TextEncoder();

function toB64(bytes: Uint8Array): string {
  let s = '';
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s);
}
function fromB64(s: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}
function toB64Url(bytes: Uint8Array): string {
  return toB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function sha256Hex(text: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(text)));
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
}

/* ---------- input checks ---------- */

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

export function passwordProblem(password: string): string | null {
  if (password.length < 8) return 'Use at least 8 characters for your password.';
  if (password.length > 128) return 'Password is too long (128 characters max).';
  return null;
}

/* ---------- password hashing (PBKDF2-SHA256, per-user random salt) ---------- */

async function derive(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${toB64(salt)}$${toB64(hash)}`;
}

const DUMMY_SALT = new Uint8Array(16);

/** Pass null when the account does not exist: the same work is done so timing doesn't reveal it. */
export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  if (!stored) {
    await derive(password, DUMMY_SALT, PBKDF2_ITERATIONS);
    return false;
  }
  const [scheme, iterStr, saltB64, hashB64] = stored.split('$');
  const iterations = Number(iterStr);
  if (scheme !== 'pbkdf2' || !Number.isInteger(iterations) || iterations > PBKDF2_ITERATIONS || !saltB64 || !hashB64) return false;
  const expected = fromB64(hashB64);
  const actual = await derive(password, fromB64(saltB64), iterations);
  if (expected.length !== actual.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected[i] ^ actual[i];
  return diff === 0;
}

/* ---------- sessions ---------- */

export async function createSession(env: AppEnv, userId: string) {
  const token = toB64Url(crypto.getRandomValues(new Uint8Array(32)));
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(await sha256Hex(token), userId, expires.toISOString())
    .run();
  // tidy up expired sessions whenever a new one is created
  await env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(new Date().toISOString()).run();
  return { token, expires };
}

function readToken(request: Request): string | null {
  const header = request.headers.get('cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > -1 && part.slice(0, i).trim() === SESSION_COOKIE) return part.slice(i + 1).trim() || null;
  }
  return null;
}

const isHttps = (request: Request) => new URL(request.url).protocol === 'https:';

export function sessionCookie(request: Request, token: string, expires: Date): string {
  return `${SESSION_COOKIE}=${token}; Path=/; Expires=${expires.toUTCString()}; HttpOnly; SameSite=Lax${isHttps(request) ? '; Secure' : ''}`;
}
export function clearedCookie(request: Request): string {
  return `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${isHttps(request) ? '; Secure' : ''}`;
}

export async function getSessionUser(request: Request, env: AppEnv): Promise<SessionUser | null> {
  const token = readToken(request);
  if (!token) return null;
  return env.DB.prepare(
    `SELECT users.id AS id, users.email AS email
       FROM sessions JOIN users ON users.id = sessions.user_id
      WHERE sessions.token_hash = ? AND sessions.expires_at > ?`
  )
    .bind(await sha256Hex(token), new Date().toISOString())
    .first<SessionUser>();
}

export async function requireUser(request: Request, env: AppEnv): Promise<SessionUser> {
  const user = await getSessionUser(request, env);
  if (!user) throw new Error('UNAUTHENTICATED');
  return user;
}

export async function destroySession(request: Request, env: AppEnv) {
  const token = readToken(request);
  if (!token) return;
  await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256Hex(token)).run();
}

/* ---------- login throttling (per email + IP) ---------- */

export const throttleKey = (request: Request, email: string) =>
  `${email}|${request.headers.get('cf-connecting-ip') ?? 'unknown'}`;

export async function isThrottled(env: AppEnv, key: string): Promise<boolean> {
  const row = await env.DB.prepare('SELECT failures, window_start FROM login_attempts WHERE key = ?')
    .bind(key)
    .first<{ failures: number; window_start: string }>();
  if (!row) return false;
  if (Date.now() - Date.parse(row.window_start) > THROTTLE_WINDOW_MS) return false;
  return row.failures >= MAX_FAILS;
}

export async function recordFailure(env: AppEnv, key: string) {
  const now = new Date().toISOString();
  const cutoff = new Date(Date.now() - THROTTLE_WINDOW_MS).toISOString();
  await env.DB.prepare(
    `INSERT INTO login_attempts (key, failures, window_start) VALUES (?, 1, ?)
     ON CONFLICT(key) DO UPDATE SET
       failures = CASE WHEN window_start < ? THEN 1 ELSE failures + 1 END,
       window_start = CASE WHEN window_start < ? THEN ? ELSE window_start END`
  )
    .bind(key, now, cutoff, cutoff, now)
    .run();
}

export async function clearFailures(env: AppEnv, key: string) {
  await env.DB.prepare('DELETE FROM login_attempts WHERE key = ?').bind(key).run();
}

/* ---------- request guards + error mapping ---------- */

/** Browsers always send Origin on cross-site writes; reject any that isn't this site. */
export function assertSameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin) return;
  let host = '';
  try {
    host = new URL(origin).host;
  } catch {
    throw new Error('FORBIDDEN');
  }
  if (host !== new URL(request.url).host) throw new Error('FORBIDDEN');
}

export function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export function errorResponse(error: unknown) {
  const code = error instanceof Error ? error.message : '';
  if (code === 'UNAUTHENTICATED') return fail('UNAUTHENTICATED', 401);
  if (code === 'FORBIDDEN') return fail('FORBIDDEN', 403);
  console.error('EmpiricX API error:', error);
  return fail('Something went wrong on the server. Please try again.', 500);
}

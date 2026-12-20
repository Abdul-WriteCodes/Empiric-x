import { NextResponse } from 'next/server';
import { getAppEnv } from '@/lib/cloudflare';
import {
  assertSameOrigin, clearFailures, createSession, errorResponse, fail, isThrottled,
  normalizeEmail, recordFailure, sessionCookie, throttleKey, verifyPassword,
} from '@/lib/auth';
import { track } from '@/lib/events';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const body = (await request.json().catch(() => null)) as { email?: unknown; password?: unknown } | null;
    const email = normalizeEmail(body?.email);
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!email || !password || password.length > 128) return fail('Incorrect email or password.', 401);

    const env = getAppEnv();
    const key = throttleKey(request, email);
    if (await isThrottled(env, key)) return fail('Too many failed attempts. Please wait 15 minutes and try again.', 429);

    const user = await env.DB.prepare('SELECT id, password_hash FROM users WHERE email = ?')
      .bind(email)
      .first<{ id: string; password_hash: string }>();
    const ok = await verifyPassword(password, user?.password_hash ?? null);
    if (!user || !ok) {
      await recordFailure(env, key);
      return fail('Incorrect email or password.', 401);
    }

    await clearFailures(env, key);
    await track(env, user.id, 'login');
    const { token, expires } = await createSession(env, user.id);
    const res = NextResponse.json({ user: { email } });
    res.headers.append('set-cookie', sessionCookie(request, token, expires));
    return res;
  } catch (error) {
    return errorResponse(error);
  }
}

import { NextResponse } from 'next/server';
import { getAppEnv } from '@/lib/cloudflare';
import {
  assertSameOrigin, createSession, errorResponse, fail, hashPassword,
  normalizeEmail, passwordProblem, sessionCookie,
} from '@/lib/auth';
import { clientIp, rateLimit } from '@/lib/ratelimit';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const body = (await request.json().catch(() => null)) as { email?: unknown; password?: unknown } | null;
    const email = normalizeEmail(body?.email);
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!email) return fail('Enter a valid email address.', 400);
    const problem = passwordProblem(password);
    if (problem) return fail(problem, 400);

    const env = getAppEnv();
    // Generous on purpose: many phones share one network address. The real defence against fake accounts is
    // that free trial credits will only be granted after the email is verified (next release).
    if (!(await rateLimit(env, `signup:${clientIp(request)}`, 10, 3_600_000))) {
      return fail('Too many sign-ups from this network. Please try again in an hour.', 429);
    }

    const exists = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
    if (exists) return fail('An account with this email already exists. Try signing in.', 409);

    const id = crypto.randomUUID();
    try {
      await env.DB.prepare('INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)')
        .bind(id, email, await hashPassword(password))
        .run();
    } catch {
      // lost a race with another signup for the same email (UNIQUE constraint)
      return fail('An account with this email already exists. Try signing in.', 409);
    }

    const { token, expires } = await createSession(env, id);
    const res = NextResponse.json({ user: { email } }, { status: 201 });
    res.headers.append('set-cookie', sessionCookie(request, token, expires));
    return res;
  } catch (error) {
    return errorResponse(error);
  }
}

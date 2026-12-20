import { NextResponse } from 'next/server';
import { getAppEnv } from '@/lib/cloudflare';
import { assertSameOrigin, clearedCookie, destroySession, errorResponse } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await destroySession(request, getAppEnv());
    const res = NextResponse.json({ ok: true });
    res.headers.append('set-cookie', clearedCookie(request));
    return res;
  } catch (error) {
    return errorResponse(error);
  }
}

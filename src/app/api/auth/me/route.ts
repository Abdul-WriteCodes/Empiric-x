import { NextResponse } from 'next/server';
import { getAppEnv } from '@/lib/cloudflare';
import { errorResponse, requireUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const user = await requireUser(request, getAppEnv());
    return NextResponse.json({ user: { email: user.email } }, { headers: { 'cache-control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}

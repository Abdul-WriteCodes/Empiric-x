import type { AppEnv } from './cloudflare';

export const clientIp = (request: Request) => request.headers.get('cf-connecting-ip') ?? 'unknown';

/** Counts one hit and returns true while the caller is still under the limit (fixed window). */
export async function rateLimit(env: AppEnv, key: string, max: number, windowMs: number): Promise<boolean> {
  const now = new Date().toISOString();
  const cutoff = new Date(Date.now() - windowMs).toISOString();
  const row = await env.DB.prepare(
    `INSERT INTO rate_limits (key, hits, window_start) VALUES (?, 1, ?)
     ON CONFLICT(key) DO UPDATE SET
       hits = CASE WHEN window_start < ? THEN 1 ELSE hits + 1 END,
       window_start = CASE WHEN window_start < ? THEN ? ELSE window_start END
     RETURNING hits`
  )
    .bind(key, now, cutoff, cutoff, now)
    .first<{ hits: number }>();
  if (Math.random() < 0.02) {
    await env.DB.prepare('DELETE FROM rate_limits WHERE window_start < ?')
      .bind(new Date(Date.now() - 2 * 86_400_000).toISOString())
      .run();
  }
  return (row?.hits ?? 1) <= max;
}

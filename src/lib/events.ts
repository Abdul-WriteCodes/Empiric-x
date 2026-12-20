import type { AppEnv } from './cloudflare';

/** The only things worth logging, because no other table records them. */
export type EventName = 'login';

/**
 * Records one event. It can never throw: a logging problem must not break signing in or any other action.
 * Keep `detail` short and free of personal data.
 */
export async function track(env: AppEnv, userId: string, name: EventName, detail?: string): Promise<void> {
  try {
    await env.DB.prepare('INSERT INTO events (user_id, name, detail, created_at) VALUES (?, ?, ?, ?)')
      .bind(userId, name, detail ? detail.slice(0, 120) : null, new Date().toISOString())
      .run();
    if (Math.random() < 0.01) {
      // housekeeping: keep a year of history
      await env.DB.prepare('DELETE FROM events WHERE created_at < ?')
        .bind(new Date(Date.now() - 365 * 86_400_000).toISOString())
        .run();
    }
  } catch (error) {
    console.error('EmpiricX event not recorded:', error instanceof Error ? error.message : error);
  }
}

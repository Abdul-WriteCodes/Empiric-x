import { getCloudflareContext } from '@opennextjs/cloudflare';

export interface D1Result<T = unknown> {
  results?: T[];
  success: boolean;
  meta?: { changes?: number };
}

export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = unknown>(columnName?: string): Promise<T | null>;
  all<T = unknown>(): Promise<D1Result<T>>;
  run<T = unknown>(): Promise<D1Result<T>>;
}

export interface D1Database {
  prepare(query: string): D1Statement;
  batch(statements: D1Statement[]): Promise<D1Result[]>;
}

export interface AppEnv {
  DB: D1Database;
  // Worker secrets (set in Cloudflare, never committed). Added as each feature ships.
  OPENAI_API_KEY?: string;
  FLUTTERWAVE_SECRET_KEY?: string;
  FLUTTERWAVE_SECRET_HASH?: string;
  // Who may open /admin: comma-separated emails.
  ADMIN_EMAILS?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  EMAIL_FROM_NAME?: string;
}

export function getAppEnv(): AppEnv {
  const { env } = getCloudflareContext();
  return env as unknown as AppEnv;
}

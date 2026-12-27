import { env } from "cloudflare:workers";

type Row = Record<string, any>;

/** Runs one statement. JSON columns come back as text. */
export const q = async <T extends Row = Row>(sql: string, ...params: unknown[]): Promise<T[]> => (await env.DB.prepare(sql).bind(...params).all<T>()).results;

/** Runs statements together: all of them happen, or none. */
export const batch = (...statements: [string, ...unknown[]][]) => env.DB.batch(statements.map(([sql, ...params]) => env.DB.prepare(sql).bind(...params)));

/** Cloudflare's cache for whole responses. The browser typings don't know it. */
export const cache = () => (caches as unknown as { default: Cache }).default;

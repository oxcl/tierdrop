import { mkdirSync } from "node:fs";

type Row = Record<string, any>;
export type Query = <T extends Row = Row>(sql: string, params?: unknown[]) => Promise<T[]>;
type Db = { q: Query; tx: <T>(fn: (q: Query) => Promise<T>) => Promise<T> };

const SCHEMA = `
create table if not exists users (
  id text primary key, token_hash text unique not null, name text not null default 'Guest',
  created_at timestamptz not null default now());
create table if not exists images (
  id text primary key, user_id text not null references users on delete cascade,
  type text not null, bytes bytea not null, created_at timestamptz not null default now());
create table if not exists lists (
  id text primary key, user_id text not null references users on delete cascade,
  title text not null, items jsonb not null, games jsonb not null,
  players int not null default 0, pos_sum jsonb not null, hidden boolean not null default false,
  created_at timestamptz not null default now());
create index if not exists lists_new on lists (created_at desc) where not hidden;
create table if not exists plays (
  id text primary key, list_id text not null references lists on delete cascade,
  user_id text not null references users on delete cascade, rounds jsonb not null,
  ranking jsonb not null, tiers jsonb not null, vs text references plays on delete set null,
  created_at timestamptz not null default now());
create index if not exists plays_list on plays (list_id, created_at);
create index if not exists plays_user on plays (user_id, created_at);
create table if not exists pair_votes (
  list_id text not null references lists on delete cascade, a int not null, b int not null,
  a_wins int not null, n int not null, primary key (list_id, a, b));
alter table lists add column if not exists featured boolean not null default false;
create table if not exists dailies (
  day date primary key, list_id text not null references lists on delete cascade);
create table if not exists reports (
  target text not null, reporter_id text not null references users on delete cascade,
  reason text not null, created_at timestamptz not null default now(), primary key (target, reporter_id));
create table if not exists blocks (
  user_id text not null references users on delete cascade,
  blocked_id text not null references users on delete cascade, primary key (user_id, blocked_id));
create table if not exists group_results (
  id text primary key, list_id text not null references lists on delete cascade,
  data jsonb not null, created_at timestamptz not null default now());
create table if not exists parties (
  code text primary key, user_id text not null, list_id text not null references lists on delete cascade,
  phase text not null default 'lobby', cards jsonb not null default '[]', seed int not null,
  deadline timestamptz, result_id text references group_results on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index if not exists parties_user on parties (user_id, created_at);
create table if not exists party_players (
  code text not null references parties on delete cascade, user_id text not null references users on delete cascade,
  seat int not null, face int not null, seen_at timestamptz not null default now(),
  gone boolean not null default false, kicked boolean not null default false, play_id text, primary key (code, user_id));
create table if not exists party_answers (
  code text not null references parties on delete cascade, n int not null,
  user_id text not null references users on delete cascade, a jsonb not null, primary key (code, n, user_id));
`;

async function open(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { default: pg } = await import("pg");
    const pool = new pg.Pool({ connectionString: url });
    // Several servers can start at once. They set up the tables one after the other.
    await pool.query(`select pg_advisory_xact_lock(7318); ${SCHEMA}`);
    return {
      q: async (sql, params) => (await pool.query(sql, params as any[])).rows,
      tx: async (fn) => {
        const c = await pool.connect();
        try {
          await c.query("begin");
          const out = await fn(async (sql, params) => (await c.query(sql, params as any[])).rows as any);
          await c.query("commit");
          return out;
        } catch (e) {
          await c.query("rollback");
          throw e;
        } finally {
          c.release();
        }
      },
    };
  }
  if (process.env.VERCEL) throw new Error("DATABASE_URL is required in production");
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env.PGLITE_DIR ?? ".data/pg";
  if (!dir.startsWith("memory:")) mkdirSync(dir, { recursive: true });
  const lite = new PGlite(dir);
  await lite.exec(SCHEMA);
  return {
    q: async (sql, params) => (await lite.query(sql, params as any[])).rows as any,
    tx: (fn) => lite.transaction((t) => fn(async (sql, params) => (await t.query(sql, params as any[])).rows as any)),
  };
}

const shared = globalThis as unknown as { tierdropDb?: Promise<Db> };
const db = () => (shared.tierdropDb ??= open().catch((e) => {
  // The next request tries again, so a database that was briefly away doesn't take the site down for good.
  shared.tierdropDb = undefined;
  throw e;
}));

export const q: Query = async (sql, params) => (await db()).q(sql, params);
export const tx: Db["tx"] = async (fn) => (await db()).tx(fn);

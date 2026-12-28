import { env } from "cloudflare:workers";
import { type GameId, type Outcome, type Shared, counted, everyone, fits, gameOf } from "../lib/games.ts";
import { LONGEST, moves } from "../lib/moving.ts";
import { MOST_ROUNDS, type Round, best, cleanMix } from "../lib/mix.ts";
import { OURS, ourSet } from "../lib/ours.ts";
import { type PhotoSet, type Pic, type SetCard, toCard } from "../lib/types.ts";
import { batch, q } from "./db.ts";

export class Oops extends Error {
  constructor(public status: 400 | 401 | 403 | 404 | 413 | 429, message: string) {
    super(message);
  }
}

export type User = { id: string; name: string };

const DAY = 86_400_000;
/** Hot sets cool down by half in this time. */
const HALF_LIFE = 3 * DAY;
/** No side of an uploaded photo is longer than this. Phones and browsers make them smaller before sending. */
/** Percentages only show once this many people are behind them. */
export const CROWD_MIN = 3;
const REPORTS_TO_HIDE = 3;
const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";
export const newId = (len = 10) => Array.from(crypto.getRandomValues(new Uint8Array(len)), (b) => ALPHABET[b % 32]).join("");
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const hash = async (token: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
export const clean = (s: unknown, max: number) =>
  typeof s === "string" ? s.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";

// --- people ---------------------------------------------------------------------------------

export async function createUser(): Promise<{ token: string; user: User }> {
  const token = hex(crypto.getRandomValues(new Uint8Array(24)));
  const user = { id: newId(), name: "Guest" };
  await q("insert into users (id, token_hash, created_at) values (?, ?, ?)", user.id, await hash(token), Date.now());
  return { token, user };
}

export async function userByToken(token: string | undefined | null): Promise<User | null> {
  if (!token) return null;
  const [u] = await q<User>("select id, name from users where token_hash = ?", await hash(token));
  return u ?? null;
}

export async function renameUser(user: User, name: unknown): Promise<User> {
  const next = clean(name, 24);
  if (!next) throw new Oops(400, "Pick a name with at least one letter.");
  await q("update users set name = ? where id = ?", next, user.id);
  return { ...user, name: next };
}

export async function deleteUser(id: string) {
  const [pictures, sets] = [await q("select id from images where user_id = ?", id), await q("select id from sets where user_id = ?", id)];
  for (const s of sets) await dropSet(s.id);
  for (let k = 0; k < pictures.length; k += 1000) await env.PICTURES.delete(pictures.slice(k, k + 1000).map((x) => x.id));
  await q("delete from users where id = ?", id);
}

async function limit(table: "sets" | "images" | "results", user: User, perDay: number) {
  const [{ n }] = await q(`select count(*) as n from ${table} where user_id = ? and created_at > ?`, user.id, Date.now() - DAY);
  if (n >= perDay) throw new Oops(429, "That's a lot for one day. Try again tomorrow.");
}

// --- photos ---------------------------------------------------------------------------------

/** What kind of picture this is and its longest side, or null for anything but a WebP, GIF or JPEG. */
function look(b: Uint8Array): { type: string; side: number } | null {
  if (b.length < 40) return null;
  const v = new DataView(b.buffer, b.byteOffset, b.length);
  if (v.getUint16(0) === 0xffd8) {
    // A JPEG is a chain of parts. One of them says how big it is.
    for (let at = 2; at + 9 < b.length && b[at] === 0xff; at += 2 + v.getUint16(at + 2))
      if (b[at + 1] >= 0xc0 && b[at + 1] <= 0xc3) return { type: "image/jpeg", side: Math.max(v.getUint16(at + 5), v.getUint16(at + 7)) };
    return null;
  }
  const text = (at: number) => String.fromCharCode(...b.subarray(at, at + 4));
  if (text(0) === "GIF8") return { type: "image/gif", side: Math.max(v.getUint16(6, true), v.getUint16(8, true)) };
  if (text(0) !== "RIFF" || text(8) !== "WEBP") return null;
  const u24 = (at: number) => v.getUint16(at, true) + (b[at + 2] << 16) + 1;
  const webp = (...sides: number[]) => ({ type: "image/webp", side: Math.max(...sides) });
  if (text(12) === "VP8X") return webp(u24(24), u24(27));
  if (text(12) === "VP8 ") return webp(v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff);
  if (text(12) === "VP8L") { const n = v.getUint32(21, true); return webp((n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1); }
  return null;
}

/** A WebP can say where it was taken. Photos lose that on the phone already, but ones that move come as they are. */
function forget(b: Uint8Array): Uint8Array {
  const v = new DataView(b.buffer, b.byteOffset, b.length);
  const parts = [b.slice(0, 12)];
  for (let at = 12; at + 8 <= b.length; ) {
    const end = Math.min(b.length, at + 8 + v.getUint32(at + 4, true) + (v.getUint32(at + 4, true) % 2));
    if (!["EXIF", "XMP "].includes(String.fromCharCode(...b.subarray(at, at + 4)))) parts.push(b.slice(at, end));
    at = end;
  }
  // Says up front that those two parts are in it, and how long everything is.
  if (parts[1]?.[0] === 86 && parts[1][3] === 88) parts[1][8] &= ~12;
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  parts.reduce((at, p) => (out.set(p, at), at + p.length), 0);
  new DataView(out.buffer).setUint32(4, out.length - 8, true);
  return out;
}

export async function addImage(user: User, bytes: Uint8Array): Promise<string> {
  const seen = look(bytes);
  if (!seen || seen.side > LONGEST) throw new Oops(400, "That file isn't a photo we can read.");
  const moving = moves(bytes);
  if (bytes.length > 1_500_000 && !moving) throw new Oops(413, "That's too big.");
  await limit("images", user, 400);
  const id = newId(16);
  await env.PICTURES.put(id, moving && seen.type === "image/webp" ? forget(bytes) : bytes, { httpMetadata: { contentType: seen.type } });
  await q("insert into images (id, user_id, created_at) values (?, ?, ?)", id, user.id, Date.now());
  return id;
}

// --- sets -----------------------------------------------------------------------------------

/** How a set is kept: photos by their id, w for wide ones. */
type Kept = { name: string; shots: { id: string; w?: 1 }[] }[];
export const MOST = { items: 64, shots: 6 };

export async function createSet(user: User, body: any): Promise<string> {
  const title = clean(body?.title, 60);
  if (!title) throw new Oops(400, "Give your set a name.");
  if (!Array.isArray(body?.items) || body.items.length < 4 || body.items.length > MOST.items) throw new Oops(400, `A set needs 4 to ${MOST.items} photos.`);
  const items: Kept = body.items.map((x: any) => ({
    name: clean(x?.name, 40),
    shots: (Array.isArray(x?.shots) ? x.shots : []).slice(0, MOST.shots).map((s: any) => ({ id: clean(s?.id, 20), ...(s?.wide === true && { w: 1 as const }) })),
  }));
  const mix = cleanMix(body.mix, items.length);
  if (!mix.length) throw new Oops(400, "Pick at least one game.");
  const ids = items.flatMap((x) => x.shots.map((s) => s.id));
  if (items.some((x) => !x.shots.length)) throw new Oops(400, "One of them has no photo.");
  const [{ n }] = await q("select count(*) as n from images where user_id = ? and id in (select value from json_each(?))", user.id, JSON.stringify(ids));
  if (n !== new Set(ids).size) throw new Oops(400, "A photo didn't arrive. Add it again.");
  await limit("sets", user, 30);
  const [id, now] = [newId(), Date.now()];
  await q("insert into sets (id, user_id, title, items, mix, public, hot, created_at) values (?, ?, ?, ?, ?, ?, ?, ?)", id, user.id, title, JSON.stringify(items), JSON.stringify(mix), body.public === true ? 1 : 0, now / HALF_LIFE, now);
  return id;
}

const picsOf = (kept: string): Pic[] => (JSON.parse(kept) as Kept).map(({ name, shots }) => {
  const [first, ...more] = shots.map((s) => ({ src: `/i/${s.id}`, safe: true, ...(s.w ? { wide: true } : { at: "50% 25%" }) }));
  return { name, ...first, ...(more.length && { more }) };
});
const toSet = (r: any): PhotoSet => {
  const pics = picsOf(r.items);
  // Sets from before people could choose the games, or with only games that are gone, get a few that nearly always work.
  const mix = cleanMix(r.mix && JSON.parse(r.mix), pics.length);
  return { id: r.id, title: r.title, mix: mix.length ? mix : cleanMix(["smash", "mini", "knockout"], pics.length), author: r.author, authorId: r.user_id, plays: r.plays, pics };
};

/** What people shared with everyone, most popular first, or everything of one person. */
const listed = (viewer: User | null, mine = false) => q(
    `select s.*, u.name as author from sets s join users u on u.id = s.user_id
     where ${mine ? "s.user_id = ?1" : "s.public = 1 and s.hidden = 0 and not exists (select 1 from blocks b where b.user_id = ?1 and b.blocked_id = s.user_id)"}
     order by ${mine ? "s.created_at" : "s.hot"} desc limit ${mine ? 100 : 40}`, viewer?.id ?? "");
export async function listSets(viewer: User | null, mine = false): Promise<SetCard[]> {
  const rows = await listed(viewer, mine);
  return rows.map((r) => toCard(toSet(r), r.created_at));
}

type Numbers = { plays: number; heat: number; top?: { item: number; share: number } };
let kept: { key: string; at: number; numbers: Promise<Map<string, Numbers>> } | null = null;
/** How sets are doing. Everyone sees the same numbers, so they're worked out once a minute at most. */
function numbers(ids: string[]): Promise<Map<string, Numbers>> {
  const key = JSON.stringify(ids);
  if (kept?.key !== key || Date.now() - kept.at > 60_000) {
    const mine = kept = { key, at: Date.now(), numbers: count(key) };
    // A failure shouldn't stick around for that minute.
    mine.numbers.catch(() => { if (kept === mine) kept = null; });
  }
  return kept.numbers;
}
async function count(ids: string) {
  const [tallies, lately] = await Promise.all([
    q("select set_id, item, n from tallies where set_id in (select value from json_each(?)) and game = 'mix'", ids),
    q("select set_id, count(*) as n from results where set_id in (select value from json_each(?)) and first = 1 and created_at > ? group by set_id", ids, Date.now() - HALF_LIFE),
  ]);
  const heat = new Map(lately.map((r) => [r.set_id, r.n]));
  const all = new Map<string, Numbers>();
  for (const { set_id: id, n } of tallies.filter((t) => t.item === -1)) {
    const first = tallies.filter((t) => t.set_id === id && t.item >= 0).sort((a, b) => b.n - a.n)[0];
    all.set(id, { plays: n, heat: heat.get(id) ?? 0, ...(first && n >= CROWD_MIN && { top: { item: first.item, share: Math.round((100 * first.n) / n) } }) });
  }
  return all;
}
const topOf = (pics: Pic[], n?: Numbers) => (n?.top && pics[n.top.item] ? { top: { ...pics[n.top.item], more: undefined, share: n.top.share } } : {});

/** A set with how it's doing. */
export async function withNumbers(set: PhotoSet): Promise<PhotoSet> {
  const n = (await count(JSON.stringify([set.id]))).get(set.id);
  return { ...set, plays: n?.plays ?? 0, ...topOf(set.pics, n) };
}

/** Everything for the front page: ours, and what people shared with everyone. Sorting is up to whoever shows it. */
export async function feed(viewer: User | null): Promise<SetCard[]> {
  const rows = await listed(viewer);
  const sets: [PhotoSet, number][] = [...OURS.map((s): [PhotoSet, number] => [ourSet(s.id)!, Date.parse(s.created)]), ...rows.map((r): [PhotoSet, number] => [toSet(r), r.created_at])];
  const by = await numbers(sets.map(([s]) => s.id));
  return sets.map(([s, created]) => {
    const n = by.get(s.id);
    return { ...toCard(s, created), plays: n?.plays ?? 0, heat: n?.heat ?? 0, ...topOf(s.pics, n) };
  });
}

/** One of ours or somebody's. Anyone with the link can open a set, listed or not. */
export async function getSet(id: string, viewer?: User | null): Promise<PhotoSet | null> {
  const ours = ourSet(id);
  if (ours) return ours;
  const [r] = await q("select s.*, u.name as author from sets s join users u on u.id = s.user_id where s.id = ? and (s.hidden = 0 or s.user_id = ?)", id, viewer?.id ?? "");
  return r ? toSet(r) : null;
}

/** A set and everything that's only about it, photos included. */
async function dropSet(id: string) {
  const [s] = await q("select items from sets where id = ?", id);
  if (!s) return;
  const shots = (JSON.parse(s.items) as Kept).flatMap((x) => x.shots.map((y) => y.id));
  await batch(["delete from sets where id = ?", id], ["delete from results where set_id = ?", id], ["delete from tallies where set_id = ?", id]);
  // Photos that are also in another set of theirs stay.
  const free = await q(`delete from images where id in (select value from json_each(?1)) and not exists (select 1 from sets where instr(items, images.id)) returning id`, JSON.stringify(shots));
  if (free.length) await env.PICTURES.delete(free.map((x) => x.id));
}
export async function deleteSet(user: User, id: string) {
  if (!(await q("select 1 from sets where id = ? and user_id = ?", id, user.id)).length) throw new Oops(404, "That set isn't yours or is already gone.");
  await dropSet(id);
}

// --- results --------------------------------------------------------------------------------

/** Saves a finished mix, and counts it for the crowd if it's this person's first with this set. */
export async function addResult(user: User, body: any): Promise<string> {
  await limit("results", user, 400);
  const setId = clean(body?.set, 20);
  const set = await getSet(setId, user);
  if (!set) throw new Oops(404, "This set is gone.");
  const given: any[] = Array.isArray(body?.rounds) ? body.rounds : [];
  const known = cleanMix(given.map((r) => r?.game), set.pics.length);
  if (!given.length || given.length > MOST_ROUNDS || known.length !== given.length || !given.every((r) => fits(r.game, set.pics.length, r.deal, r.outcome))) throw new Oops(400, "That's not how this one ends.");
  const rounds: Round[] = given.map(({ game, deal, outcome }) => ({ game, deal, outcome }));
  const [id, now] = [newId(), Date.now()];
  const tally = [...rounds.map((r) => ({ game: r.game as string, o: counted(r.game, r.outcome) })), { game: "mix", o: [[best(rounds), 0]] as Outcome }]
    .flatMap(({ game, o }) => [[-1, 0], ...o].map(([item, slot]) => [game, item, slot]));
  const counts = "exists (select 1 from results where id = ?1 and first = 1)";
  await batch(
    [`insert into results (id, set_id, game, user_id, deal, outcome, first, created_at)
      select ?1, ?2, 'mix', ?3, '[]', ?4, not exists (select 1 from results where set_id = ?2 and game = 'mix' and user_id = ?3), ?5`,
      id, setId, user.id, JSON.stringify(rounds), now],
    [`insert into tallies (set_id, game, item, slot, n) select ?2, value ->> 0, value ->> 1, value ->> 2, 1 from json_each(?3) where ${counts}
      on conflict do update set n = n + 1`, id, setId, JSON.stringify(tally)],
    // Adds one player's worth of heat: hot stays the logarithm of a sum that halves over time.
    [`update sets set plays = plays + 1, hot = max(hot, ?2) + log2(1 + pow(2, -abs(hot - ?2))) where id = ?3 and ${counts}`, id, now / HALF_LIFE, setId],
  );
  kept = null;
  return id;
}

/** Results from before there were mixes are a single game. Rounds of games that are gone are left out. */
const roundsOf = (r: any): Round[] => (r.game === "mix" ? JSON.parse(r.outcome) : [{ game: r.game as GameId, deal: JSON.parse(r.deal), outcome: JSON.parse(r.outcome) }]).filter((x: Round) => gameOf(x.game));

export async function getResult(id: string): Promise<Shared | null> {
  const [r] = await q("select r.*, u.name from results r join users u on u.id = r.user_id where r.id = ?", id);
  const set = r && (await getSet(r.set_id));
  if (!set) return null;
  const rounds = roundsOf(r);
  if (!rounds.length) return null;
  const tally = await q("select game, item, slot, n from tallies where set_id = ? and game in (select value from json_each(?))", r.set_id, JSON.stringify(["mix", ...rounds.map((x) => x.game)]));
  const n = (game: string, item: number, slot?: number) => tally.reduce((sum, t) => sum + (t.game === game && t.item === item && (slot === undefined || t.slot === slot) ? t.n : 0), 0);
  const part = (n: number, of: number) => (of < CROWD_MIN ? null : Math.round((100 * n) / of));
  const top = best(rounds);
  return {
    id: r.id, name: r.name, userId: r.user_id, set, best: top, share: part(n("mix", top), n("mix", -1)),
    rounds: rounds.map(({ game, deal, outcome }) => {
      const same = new Map(counted(game, outcome));
      return { game, deal, outcome, crowd: outcome.map(([k], at) => {
        const slot = same.get(k);
        if (slot === undefined || (same.size === 1 && at > 0)) return null;
        // Not everyone gets dealt everyone. With tiers and marks it's known who did, otherwise it's out of all games.
        return part(n(game, k, slot), everyone(game) ? n(game, k) : n(game, -1));
      }) };
    }),
  };
}

export async function myResults(user: User) {
  const rows = await q(
    `select r.id, r.game, r.set_id, r.deal, r.outcome, s.title, s.items from results r left join sets s on s.id = r.set_id
     where r.user_id = ? order by r.created_at desc limit 50`, user.id);
  return rows.flatMap((r) => {
    const pics = r.items ? picsOf(r.items) : ourSet(r.set_id)?.pics;
    const rounds = roundsOf(r);
    const top = rounds.length ? pics?.[best(rounds)] : undefined;
    return top ? [{ id: r.id as string, set: (r.title ?? ourSet(r.set_id)!.title) as string, top: { ...top, more: undefined } }] : [];
  });
}

// --- safety ---------------------------------------------------------------------------------

export async function report(user: User, body: any) {
  const kind = body?.kind === "user" ? "user" : "set";
  const id = clean(body?.id, 20);
  const [exists] = await q(`select 1 from ${kind}s where id = ?`, id);
  if (!exists) throw new Oops(404, "That's already gone.");
  await q("insert into reports (target, reporter_id, reason, created_at) values (?, ?, ?, ?) on conflict do nothing", `${kind}:${id}`, user.id, clean(body?.reason, 300) || "unspecified", Date.now());
  if (kind === "set") await q("update sets set hidden = 1 where id = ? and (select count(*) from reports where target = ?) >= 3", id, `set:${id}`);
}

export async function block(user: User, body: any) {
  const id = clean(body?.id, 20);
  if (id === user.id) throw new Oops(400, "You can't block yourself.");
  await q("insert into blocks (user_id, blocked_id) select ?, id from users where id = ? on conflict do nothing", user.id, id);
}

export const openReports = async () =>
  (await q(`select r.target, count(*) as reports, json_group_array(r.reason) as reasons, max(s.title) as title, max(s.hidden) as hidden
     from reports r left join sets s on r.target = 'set:' || s.id group by r.target order by 2 desc limit 200`)).map((r) => ({ ...r, reasons: JSON.parse(r.reasons), hidden: !!r.hidden }));

export async function moderate(body: any) {
  const id = clean(body?.id, 20);
  if (body?.action === "hide") await q("update sets set hidden = 1 where id = ?", id);
  else if (body?.action === "restore") await batch(["update sets set hidden = 0 where id = ?", id], ["delete from reports where target = ?", `set:${id}`]);
  else if (body?.action === "delete-user") await deleteUser(id);
  else throw new Oops(400, "Unknown action.");
}

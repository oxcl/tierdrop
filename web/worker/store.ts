import { env } from "cloudflare:workers";
import { GAMES, MAX_ITEMS, MIN_ITEMS, type GameId, type Round, evidence, fit, match, rank, tiers, validRound } from "../lib/engine.ts";
import type { Daily, Item, List, ListCard, Result } from "../lib/types.ts";
import { batch, q } from "./db.ts";
import { isLogo } from "./logos.ts";

export class Oops extends Error {
  constructor(public status: 400 | 401 | 403 | 404 | 413 | 429, message: string) {
    super(message);
  }
}

export type User = { id: string; name: string };

const DAY = 86_400_000;
/** Hot lists cool down by half in this time. */
const HALF_LIFE = 3 * DAY;
/** Uploads are square stickers of exactly this size. */
const STICKER = 480;
const CROWD_MIN = 3;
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
  const [pictures, seats] = [await q("select id from images where user_id = ?", id), await q("select distinct code from seats where user_id = ?", id)];
  await Promise.all(seats.map(({ code }) => env.ROOMS.getByName(code).forget(id)));
  for (let k = 0; k < pictures.length; k += 1000) await env.PICTURES.delete(pictures.slice(k, k + 1000).map((x) => x.id));
  await q("delete from users where id = ?", id);
}

export async function limit(table: "lists" | "images" | "plays" | "seats", user: User, perDay: number) {
  const [{ n }] = await q(`select count(*) as n from ${table} where user_id = ? and created_at > ?${table === "seats" ? " and host = 1" : ""}`, user.id, Date.now() - DAY);
  if (n >= perDay) throw new Oops(429, "That's a lot for one day. Try again tomorrow.");
}

// --- pictures -------------------------------------------------------------------------------

/** Width and height of a PNG or WebP, or null for anything else. */
function shape(b: Uint8Array): [number, number] | null {
  if (b.length < 40) return null;
  const v = new DataView(b.buffer, b.byteOffset);
  const text = (at: number) => String.fromCharCode(...b.subarray(at, at + 4));
  if (v.getUint32(0) === 0x89504e47 && text(12) === "IHDR") return [v.getUint32(16), v.getUint32(20)];
  if (text(0) !== "RIFF" || text(8) !== "WEBP") return null;
  const u24 = (at: number) => v.getUint16(at, true) + (b[at + 2] << 16) + 1;
  if (text(12) === "VP8X") return [u24(24), u24(27)];
  if (text(12) === "VP8 ") return [v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff];
  if (text(12) === "VP8L") { const n = v.getUint32(21, true); return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1]; }
  return null;
}

/** Saves a sticker that the site or app made from someone's picture. */
export async function addImage(user: User, bytes: Uint8Array): Promise<string> {
  const size = shape(bytes);
  if (size?.[0] !== STICKER || size[1] !== STICKER) throw new Oops(400, "That file isn't a picture we can read.");
  await limit("images", user, 200);
  const id = newId(16);
  await env.PICTURES.put(id, bytes, { httpMetadata: { contentType: bytes[0] === 0x89 ? "image/png" : "image/webp" } });
  await q("insert into images (id, user_id, created_at) values (?, ?, ?)", id, user.id, Date.now());
  return id;
}

// --- lists ----------------------------------------------------------------------------------

export async function createList(user: User, body: any): Promise<string> {
  const title = clean(body?.title, 60);
  if (title.length < 3) throw new Oops(400, "Give your list a title.");
  if (!Array.isArray(body?.items)) throw new Oops(400, "Add some items.");
  const items: Item[] = body.items.slice(0, MAX_ITEMS + 1).map((x: any) => ({
    name: clean(x?.name, 40),
    emoji: clean(x?.emoji, 16) || null,
    image: typeof x?.image === "string" ? x.image : null,
  }));
  if (items.length < MIN_ITEMS || items.length > MAX_ITEMS)
    throw new Oops(400, `A list needs ${MIN_ITEMS} to ${MAX_ITEMS} items.`);
  if (items.some((x) => !x.name)) throw new Oops(400, "Every item needs a name.");
  if (new Set(items.map((x) => x.name.toLowerCase())).size < items.length)
    throw new Oops(400, "Two items have the same name.");
  const pics: string[] = [];
  for (const { image } of items) if (image && !isLogo(image)) pics.push(image);
  if (pics.length) {
    const [{ n }] = await q("select count(*) as n from images where user_id = ? and id in (select value from json_each(?))", user.id, JSON.stringify(pics));
    if (n !== new Set(pics).size) throw new Oops(400, "A picture is missing. Add it again.");
  }
  const games = GAMES.filter((g) => body?.games?.includes?.(g));
  if (!games.length) throw new Oops(400, "Pick at least one game.");
  await limit("lists", user, 20);
  const id = newId();
  const now = Date.now();
  await q("insert into lists (id, user_id, title, items, games, pos_sum, hot, created_at) values (?, ?, ?, ?, ?, ?, ?, ?)",
    id, user.id, title, JSON.stringify(items), JSON.stringify(games), JSON.stringify(items.map(() => 0)), now / HALF_LIFE, now);
  return id;
}

const toCard = (r: any): ListCard => {
  const items: Item[] = JSON.parse(r.items);
  return { id: r.id, title: r.title, items: items.slice(0, 4), count: items.length, players: r.players, author: r.author };
};

export async function listLists(opts: { sort?: string; search?: string; page?: number; viewer?: User | null; mine?: boolean }) {
  const size = 24;
  const page = Math.min(200, Math.max(0, Math.floor(opts.page ?? 0) || 0));
  const search = clean(opts.search, 60).replace(/[\\%_]/g, "\\$&");
  const rows = await q(
    `select l.id, l.title, l.items, l.players, u.name as author from lists l join users u on u.id = l.user_id
     where ${opts.mine ? "l.user_id = ?1" : "l.hidden = 0 and not exists (select 1 from blocks b where b.user_id = ?1 and b.blocked_id = l.user_id)"}
       ${search ? "and l.title like ?4 escape '\\'" : ""}
     order by ${opts.sort === "new" || opts.mine ? "l.created_at" : "l.hot"} desc limit ?2 offset ?3`,
    opts.viewer?.id ?? "", size + 1, page * size, ...(search ? [`%${search}%`] : []),
  );
  return { lists: rows.slice(0, size).map(toCard), more: rows.length > size };
}

/** Best first, by average finishing position over every player's first run. */
function crowdOrder(players: number, posSum: number[]): number[] | null {
  if (players < CROWD_MIN) return null;
  return posSum.map((_, k) => k).sort((x, y) => posSum[x] - posSum[y] || x - y);
}

export async function getList(id: string, viewer?: User | null): Promise<List | null> {
  const [r] = await q(
    "select l.*, u.name as author from lists l join users u on u.id = l.user_id where l.id = ? and (l.hidden = 0 or l.user_id = ?)",
    id, viewer?.id ?? "",
  );
  if (!r) return null;
  const votes = await q("select a, b, a_wins, n from pair_votes where list_id = ?", id);
  return {
    ...toCard(r), items: JSON.parse(r.items), authorId: r.user_id, games: JSON.parse(r.games),
    crowd: crowdOrder(r.players, JSON.parse(r.pos_sum)),
    votes: votes.map((v) => [v.a, v.b, v.a_wins, v.n]),
  };
}

export async function deleteList(user: User, id: string) {
  const rows = await q("delete from lists where id = ? and user_id = ? returning id", id, user.id);
  if (!rows.length) throw new Oops(404, "That list isn't yours or is already gone.");
}

// --- plays ----------------------------------------------------------------------------------

export async function addPlay(user: User, body: any): Promise<string> {
  await limit("plays", user, 200);
  return savePlay(user, body);
}

/** Saves a run, and counts it for the crowd if it's this person's first on this list. */
export async function savePlay(user: Pick<User, "id">, body: any): Promise<string> {
  const listId = String(body?.listId);
  const [list] = await q("select items, hot from lists where id = ? and hidden = 0", listId);
  if (!list) throw new Oops(404, "This list is gone.");
  const n = JSON.parse(list.items).length;
  const rounds: Round[] = body?.rounds;
  if (!Array.isArray(rounds) || rounds.length < 3 || rounds.length > 40 || !rounds.every((r) => validRound(n, r)))
    throw new Oops(400, "Those answers don't fit this list.");
  if (rounds.filter((r) => r.g === "final").length !== 1 || rounds[rounds.length - 1].g !== "final")
    throw new Oops(400, "The final hasn't been played.");
  const kept = rounds.map(({ g, i, a }) => ({ g, i, a }));
  const f = fit(n, kept);
  const order = rank(n, kept, f);
  const places = Array<number>(n);
  order.forEach((k, pos) => (places[k] = pos / (n - 1)));
  const net = new Map<number, number>();
  for (const { x, y, p } of evidence(kept).pairs) {
    const key = Math.min(x, y) * n + Math.max(x, y);
    net.set(key, (net.get(key) ?? 0) + Math.sign(p - 0.5) * (x < y ? 1 : -1));
  }
  const votes = [...net].filter(([, v]) => v !== 0).map(([k, v]) => [Math.floor(k / n), k % n, v > 0 ? 1 : 0]);

  const id = newId();
  const now = Date.now();
  // Only a person's first run counts towards the crowd, so replaying can't stuff the vote. The database decides which one that is.
  const counts = "exists (select 1 from plays where id = ? and first = 1)";
  const [saved] = await batch(
    [`insert into plays (id, list_id, user_id, rounds, ranking, tiers, vs, first, created_at)
      select ?1, l.id, ?2, ?3, ?4, ?5, (select id from plays where id = ?6 and list_id = l.id), not exists (select 1 from plays where list_id = l.id and user_id = ?2), ?7
      from lists l where l.id = ?8 and l.hidden = 0 returning id`,
      id, user.id, JSON.stringify(kept), JSON.stringify(order), JSON.stringify(tiers(order, f.mean)), typeof body.vs === "string" ? body.vs : null, now, listId],
    // Adds one player's worth of heat: hot stays the logarithm of a sum that halves over time.
    [`update lists set players = players + 1, hot = max(hot, ?1) + log2(1 + pow(2, -abs(hot - ?1))),
        pos_sum = (select json_group_array(s.value + p.value order by s.key) from json_each(lists.pos_sum) s join json_each(?2) p on p.key = s.key)
      where id = ?3 and ${counts.replace("?", "?4")}`, now / HALF_LIFE, JSON.stringify(places), listId, id],
    [`insert into pair_votes (list_id, a, b, a_wins, n)
      select ?1, value ->> 0, value ->> 1, value ->> 2, 1 from json_each(?2) where ${counts.replace("?", "?3")}
      on conflict (list_id, a, b) do update set a_wins = a_wins + excluded.a_wins, n = n + 1`, listId, JSON.stringify(votes), id],
  );
  if (!saved.results.length) throw new Oops(404, "This list is gone.");
  return id;
}

function badge(agree: number | null, order: number[], rounds: Round[]): Result["badge"] {
  if (agree !== null) {
    if (agree < 45) return { title: "Certified Contrarian", line: "Everyone zigged. You zagged." };
    if (agree < 60) return { title: "Wild Card", line: "Nobody saw this list coming." };
    if (agree < 75) return { title: "Free Thinker", line: "Mostly with the crowd, with a few twists." };
    if (agree < 88) return { title: "Tastemaker", line: "You know what people like." };
    return { title: "Voice of the People", line: "You basically are the average." };
  }
  const pulls = rounds.filter((r) => r.g === "tug").map((r) => Math.abs(r.a[0]));
  const strength = pulls.length ? pulls.reduce((s, x) => s + x, 0) / pulls.length : 50;
  if (strength > 70) return { title: "Zero Hesitation", line: "Strong opinions, held strongly." };
  if (strength < 25) return { title: "Peacekeeper", line: "You really tried to love them all." };
  return { title: "Early Judge", line: "One of the first to rank this list." };
}

const SQUARES = ["🟥", "🟧", "🟨", "🟩", "🟦"];

export function grid(title: string, items: Item[], order: number[], tierOf: number[]): string {
  const pictures = items.filter((x) => x.emoji).length >= items.length * 0.7;
  const rows = SQUARES.flatMap((square, t) => {
    const row = order.filter((_, pos) => tierOf[pos] === t).map((k) => items[k]);
    if (!row.length) return [];
    return [`${square} ${pictures ? row.map((x) => x.emoji ?? "▫️").join("") : row.map((x) => x.name).join(", ")}`];
  });
  const top = items[order[0]];
  return [title, `👑 ${top.emoji ? `${top.emoji} ` : ""}${top.name}`, ...rows].join("\n");
}

export async function getResult(id: string): Promise<Result | null> {
  const [r] = await q(
    `select p.*, u.name, l.title, l.items, l.players, l.pos_sum, l.user_id as author_id, a.name as author
     from plays p join users u on u.id = p.user_id join lists l on l.id = p.list_id join users a on a.id = l.user_id
     where p.id = ? and l.hidden = 0`,
    id,
  );
  if (!r) return null;
  const order: number[] = JSON.parse(r.ranking);
  const items: Item[] = JSON.parse(r.items);
  const tierOf: number[] = JSON.parse(r.tiers);
  const crowd = crowdOrder(r.players, JSON.parse(r.pos_sum));
  let hotTake: Result["hotTake"] = null;
  if (crowd) {
    const gaps = order.map((item, mine) => ({ item, mine, crowd: crowd.indexOf(item) }));
    // Loving something the crowd hates is a better story than the reverse, so it wins ties.
    gaps.sort((x, y) => Math.abs(y.mine - y.crowd) - Math.abs(x.mine - x.crowd) || x.mine - y.mine);
    if (Math.abs(gaps[0].mine - gaps[0].crowd) >= Math.max(2, order.length * 0.25)) hotTake = gaps[0];
  }
  let vs: Result["vs"] = null;
  if (r.vs) {
    const [o] = await q("select p.ranking, u.name from plays p join users u on u.id = p.user_id where p.id = ?", r.vs);
    if (o) {
      const theirs: number[] = JSON.parse(o.ranking);
      const [clash] = order
        .map((item, mine) => ({ item, mine, theirs: theirs.indexOf(item) }))
        .sort((x, y) => Math.abs(y.mine - y.theirs) - Math.abs(x.mine - x.theirs) || x.mine - y.mine);
      vs = { id: r.vs, name: o.name, match: match(order, theirs), winner: theirs[0], order: theirs, clash: Math.abs(clash.mine - clash.theirs) >= 2 ? clash : null };
    }
  }
  const agree = crowd ? match(order, crowd) : null;
  return {
    id: r.id, name: r.name, userId: r.user_id,
    list: { id: r.list_id, title: r.title, items, players: r.players, author: r.author, authorId: r.author_id },
    order, tiers: tierOf, agree, hotTake, badge: badge(agree, order, JSON.parse(r.rounds)), vs,
    grid: grid(r.title, items, order, tierOf),
  };
}

export async function myPlays(user: User) {
  const rows = await q(
    `select p.id, p.ranking, l.title, l.items from plays p join lists l on l.id = p.list_id
     where p.user_id = ? and l.hidden = 0 order by p.created_at desc limit 50`,
    user.id,
  );
  return rows.map((r) => ({ id: r.id as string, title: r.title as string, winner: JSON.parse(r.items)[JSON.parse(r.ranking)[0]] as Item }));
}

// --- the daily list ---------------------------------------------------------------------------

/** A play counts for a day if it was saved then, or within half an hour after: people start just before midnight. */
const ON_THE_DAY = `p.created_at >= d.day * ${DAY} and p.created_at < d.day * ${DAY} + ${DAY + 30 * 60_000}`;

/** Today's list, chosen the first time someone asks. Lists that were used longest ago go first, in an order nobody can guess. */
async function pickDaily(day: number) {
  // If today's list was hidden, make room for another.
  await q("delete from dailies where day = ? and list_id in (select id from lists where hidden = 1)", day);
  const lists = await q("select l.id, max(d.day) as used from lists l left join dailies d on d.list_id = l.id where l.featured = 1 and l.hidden = 0 group by l.id");
  if (!lists.length) return;
  const mixed = await Promise.all(lists.map(async (l) => ({ id: l.id, used: l.used ?? -1, mix: await hash(l.id + day) })));
  mixed.sort((x, y) => x.used - y.used || (x.mix < y.mix ? -1 : 1));
  await q("insert into dailies (day, list_id) values (?, ?) on conflict do nothing", day, mixed[0].id);
}

/** Everyone gets the same list each UTC day, drawn from lists an admin has featured. */
export async function getDaily(viewer?: User | null): Promise<Daily | null> {
  const day = Math.floor(Date.now() / DAY);
  const read = async () => (await q(
    `select l.id, l.title, l.items, l.players, u.name as author,
       (select count(distinct p.user_id) from plays p where p.list_id = l.id and ${ON_THE_DAY}) as today,
       (select p.id from plays p where p.list_id = l.id and p.user_id = ?2 and ${ON_THE_DAY} order by p.created_at desc limit 1) as played
     from dailies d join lists l on l.id = d.list_id join users u on u.id = l.user_id where d.day = ?1 and l.hidden = 0`,
    day, viewer?.id ?? "",
  ))[0];
  let r = await read();
  if (!r) { await pickDaily(day); r = await read(); }
  if (!r) return null;
  let streak = 0;
  if (viewer) {
    const days = await q(
      `select distinct d.day from dailies d join plays p on p.list_id = d.list_id and p.user_id = ?1 and ${ON_THE_DAY}
       where d.day > ?2 order by 1 desc`, viewer.id, day - 400);
    let want = days[0]?.day === day - 1 ? day - 1 : day;
    for (const d of days) if (d.day === want) { streak++; want--; } else break;
  }
  return { list: toCard(r), endsAt: new Date((day + 1) * DAY).toISOString(), playersToday: r.today, streak, played: r.played ?? null };
}

// --- safety ---------------------------------------------------------------------------------

export async function report(user: User, body: any) {
  const kind = body?.kind === "user" ? "user" : "list";
  const id = clean(body?.id, 20);
  const [exists] = await q(`select 1 from ${kind === "user" ? "users" : "lists"} where id = ?`, id);
  if (!exists) throw new Oops(404, "That's already gone.");
  await q("insert into reports (target, reporter_id, reason, created_at) values (?, ?, ?, ?) on conflict do nothing",
    `${kind}:${id}`, user.id, clean(body?.reason, 300) || "unspecified", Date.now());
  if (kind === "list") {
    const [{ n }] = await q("select count(*) as n from reports where target = ?", `list:${id}`);
    // Featured lists were checked by an admin, so a few accounts can't take the daily away from everyone.
    if (n >= REPORTS_TO_HIDE) await q("update lists set hidden = 1 where id = ? and featured = 0", id);
  }
}

export async function block(user: User, body: any) {
  const id = clean(body?.id, 20);
  if (id === user.id) throw new Oops(400, "You can't block yourself.");
  await q("insert into blocks (user_id, blocked_id) select ?, id from users where id = ? on conflict do nothing", user.id, id);
}

export const openReports = async () =>
  (await q(`select r.target, count(*) as reports, json_group_array(r.reason) as reasons, max(l.title) as title, max(l.hidden) as hidden
     from reports r left join lists l on r.target = 'list:' || l.id group by r.target order by 2 desc limit 200`)).map((r) => ({ ...r, reasons: JSON.parse(r.reasons), hidden: !!r.hidden }));

export async function moderate(body: any) {
  const id = clean(body?.id, 20);
  if (body?.action === "hide") await q("update lists set hidden = 1 where id = ?", id);
  else if (body?.action === "restore") await batch(["update lists set hidden = 0 where id = ?", id], ["delete from reports where target = ?", `list:${id}`]);
  else if (body?.action === "feature" || body?.action === "unfeature") await q("update lists set featured = ? where id = ?", body.action === "feature" ? 1 : 0, id);
  else if (body?.action === "delete-user") await deleteUser(id);
  else throw new Oops(400, "Unknown action.");
}

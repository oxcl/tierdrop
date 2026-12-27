import { createHash, randomBytes } from "node:crypto";
import { q, tx, type Query } from "./db.ts";
import { GAMES, MAX_ITEMS, MIN_ITEMS, type GameId, type Round, evidence, fit, match, rank, tiers, validRound } from "./engine.ts";
import { isLogo, logoArt } from "./logos.ts";
import { type Looks, looks } from "./photo.ts";
import type { Daily, Item, List, ListCard, Result } from "./types.ts";

export class Oops extends Error {
  constructor(public status: 400 | 401 | 403 | 404 | 413 | 429, message: string) {
    super(message);
  }
}

export type User = { id: string; name: string };

const CROWD_MIN = 3;
const REPORTS_TO_HIDE = 3;
const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";
export const newId = (len = 10) => Array.from(randomBytes(len), (b) => ALPHABET[b % 32]).join("");
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
export const clean = (s: unknown, max: number) =>
  typeof s === "string" ? s.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";

// --- people ---------------------------------------------------------------------------------

export async function createUser(): Promise<{ token: string; user: User }> {
  const token = randomBytes(24).toString("base64url");
  const user = { id: newId(), name: "Guest" };
  await q("insert into users (id, token_hash) values ($1, $2)", [user.id, hash(token)]);
  return { token, user };
}

export async function userByToken(token: string | undefined | null): Promise<User | null> {
  if (!token) return null;
  const [u] = await q<User>("select id, name from users where token_hash = $1", [hash(token)]);
  return u ?? null;
}

export async function renameUser(user: User, name: unknown): Promise<User> {
  const next = clean(name, 24);
  if (!next) throw new Oops(400, "Pick a name with at least one letter.");
  await q("update users set name = $2 where id = $1", [user.id, next]);
  return { ...user, name: next };
}

export const deleteUser = (user: User) => q("delete from users where id = $1", [user.id]);

export async function limit(table: "lists" | "images" | "plays" | "parties", user: User, perDay: number) {
  const [{ n }] = await q(
    `select count(*)::int as n from ${table} where user_id = $1 and created_at > now() - interval '1 day'`,
    [user.id],
  );
  if (n >= perDay) throw new Oops(429, "That's a lot for one day. Try again tomorrow.");
}

// --- images ---------------------------------------------------------------------------------

/** Saves a picture as a finished sticker, in both looks when it has them. [best] is the one we'd pick. */
export async function addImage(user: User, bytes: Buffer): Promise<{ id: string; cut: string | null; photo: string }> {
  if (bytes.length > 4_000_000) throw new Oops(413, "That picture is too big.");
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = bytes.subarray(0, 4).toString("latin1") === "\x89PNG";
  if (!jpeg && !png) throw new Oops(400, "Use a JPEG or PNG picture.");
  await limit("images", user, 400);
  let made: Looks;
  try { made = await looks(bytes); } catch { throw new Oops(400, "That file isn't a picture we can read."); }
  const save = async (b: Buffer) => { const id = newId(16); await q("insert into images (id, user_id, type, bytes) values ($1, $2, 'image/webp', $3)", [id, user.id, b]); return id; };
  const photo = await save(made.photo);
  const cut = made.cut && (await save(made.cut));
  return { id: made.best === "cut" ? cut! : photo, cut, photo };
}

export async function getImage(id: string): Promise<{ type: string; bytes: Uint8Array } | null> {
  if (id.startsWith("logo-")) { const bytes = await logoArt(id); return bytes && { type: "image/webp", bytes }; }
  const [row] = await q("select type, bytes from images where id = $1", [id]);
  return (row as any) ?? null;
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
  for (const { image } of items) if (image && !(await isLogo(image))) pics.push(image);
  if (pics.length) {
    const [{ n }] = await q("select count(*)::int as n from images where user_id = $1 and id = any($2::text[])", [user.id, pics]);
    if (n !== new Set(pics).size) throw new Oops(400, "A picture is missing. Add it again.");
  }
  const games = GAMES.filter((g) => body?.games?.includes?.(g));
  if (!games.length) throw new Oops(400, "Pick at least one game.");
  await limit("lists", user, 20);
  const id = newId();
  await q("insert into lists (id, user_id, title, items, games, pos_sum) values ($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb)", [
    id, user.id, title, JSON.stringify(items), JSON.stringify(games), JSON.stringify(items.map(() => 0)),
  ]);
  return id;
}

const toCard = (r: any): ListCard => ({
  id: r.id, title: r.title, items: r.items.slice(0, 4), count: r.items.length, players: r.players, author: r.author,
});

export async function listLists(opts: { sort?: string; search?: string; page?: number; viewer?: User | null; mine?: boolean }) {
  const size = 24;
  const page = Math.min(200, Math.max(0, Math.floor(opts.page ?? 0) || 0));
  const search = clean(opts.search, 60).replace(/[\\%_]/g, "\\$&");
  const recent = "(select count(*) from plays p where p.list_id = l.id and p.created_at > now() - interval '7 days')";
  const rows = await q(
    `select l.id, l.title, l.items, l.players, u.name as author from lists l join users u on u.id = l.user_id
     where l.title ilike $1
       and ${opts.mine ? "l.user_id = $2" : "not l.hidden and not exists (select 1 from blocks b where b.user_id = $2 and b.blocked_id = l.user_id)"}
     order by ${opts.sort === "new" || opts.mine ? "" : `${recent} desc,`} l.created_at desc, l.id limit $3 offset $4`,
    [`%${search}%`, opts.viewer?.id ?? "", size + 1, page * size],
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
    "select l.*, u.name as author from lists l join users u on u.id = l.user_id where l.id = $1 and (not l.hidden or l.user_id = $2)",
    [id, viewer?.id ?? ""],
  );
  if (!r) return null;
  const votes = await q("select a, b, a_wins, n from pair_votes where list_id = $1", [id]);
  return {
    ...toCard(r), items: r.items, authorId: r.user_id, games: r.games,
    crowd: crowdOrder(r.players, r.pos_sum),
    votes: votes.map((v) => [v.a, v.b, v.a_wins, v.n]),
  };
}

export async function deleteList(user: User, id: string) {
  const rows = await q("delete from lists where id = $1 and user_id = $2 returning id", [id, user.id]);
  if (!rows.length) throw new Oops(404, "That list isn't yours or is already gone.");
}

// --- plays ----------------------------------------------------------------------------------

export async function addPlay(user: User, body: any): Promise<string> {
  await limit("plays", user, 200);
  return tx((q) => savePlay(q, user, body));
}

/** The same, inside a transaction that's already open. */
export async function savePlay(q: Query, user: Pick<User, "id">, body: any): Promise<string> {
  const [list] = await q("select items, players, pos_sum from lists where id = $1 and not hidden for update", [String(body?.listId)]);
  if (!list) throw new Oops(404, "This list is gone.");
  const n = list.items.length;
  const rounds: Round[] = body?.rounds;
  if (!Array.isArray(rounds) || rounds.length < 3 || rounds.length > 40 || !rounds.every((r) => validRound(n, r)))
    throw new Oops(400, "Those answers don't fit this list.");
  if (rounds.filter((r) => r.g === "final").length !== 1 || rounds[rounds.length - 1].g !== "final")
    throw new Oops(400, "The final hasn't been played.");
  const kept = rounds.map(({ g, i, a }) => ({ g, i, a }));
  const f = fit(n, kept);
  const order = rank(n, kept, f);

  let vs: string | null = null;
  if (typeof body.vs === "string") {
    const [other] = await q("select id from plays where id = $1 and list_id = $2", [body.vs, body.listId]);
    vs = other?.id ?? null;
  }
  const [before] = await q("select 1 from plays where list_id = $1 and user_id = $2 limit 1", [body.listId, user.id]);
  const id = newId();
  await q("insert into plays (id, list_id, user_id, rounds, ranking, tiers, vs) values ($1,$2,$3,$4::jsonb,$5::jsonb,$6::jsonb,$7)", [
    id, body.listId, user.id, JSON.stringify(kept), JSON.stringify(order), JSON.stringify(tiers(order, f.mean)), vs,
  ]);
  // Only a person's first run counts towards the crowd, so replaying can't stuff the vote.
  if (before) return id;

  const sum: number[] = list.pos_sum;
  order.forEach((k, pos) => (sum[k] += pos / (n - 1)));
  await q("update lists set players = players + 1, pos_sum = $2::jsonb where id = $1", [body.listId, JSON.stringify(sum)]);
  const net = new Map<number, number>();
  for (const { x, y, p } of evidence(kept).pairs) {
    const key = Math.min(x, y) * n + Math.max(x, y);
    net.set(key, (net.get(key) ?? 0) + Math.sign(p - 0.5) * (x < y ? 1 : -1));
  }
  const votes = [...net].filter(([, v]) => v !== 0);
  await q(
    `insert into pair_votes (list_id, a, b, a_wins, n)
     select $1, a, b, w, 1 from unnest($2::int[], $3::int[], $4::int[]) as v(a, b, w)
     on conflict (list_id, a, b) do update set a_wins = pair_votes.a_wins + excluded.a_wins, n = pair_votes.n + 1`,
    [body.listId, votes.map(([k]) => Math.floor(k / n)), votes.map(([k]) => k % n), votes.map(([, v]) => (v > 0 ? 1 : 0))],
  );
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
     where p.id = $1 and not l.hidden`,
    [id],
  );
  if (!r) return null;
  const order: number[] = r.ranking;
  const crowd = crowdOrder(r.players, r.pos_sum);
  let hotTake: Result["hotTake"] = null;
  if (crowd) {
    const gaps = order.map((item, mine) => ({ item, mine, crowd: crowd.indexOf(item) }));
    // Loving something the crowd hates is a better story than the reverse, so it wins ties.
    gaps.sort((x, y) => Math.abs(y.mine - y.crowd) - Math.abs(x.mine - x.crowd) || x.mine - y.mine);
    if (Math.abs(gaps[0].mine - gaps[0].crowd) >= Math.max(2, order.length * 0.25)) hotTake = gaps[0];
  }
  let vs: Result["vs"] = null;
  if (r.vs) {
    const [o] = await q("select p.ranking, u.name from plays p join users u on u.id = p.user_id where p.id = $1", [r.vs]);
    if (o) {
      const theirs: number[] = o.ranking;
      const [clash] = order
        .map((item, mine) => ({ item, mine, theirs: theirs.indexOf(item) }))
        .sort((x, y) => Math.abs(y.mine - y.theirs) - Math.abs(x.mine - x.theirs) || x.mine - y.mine);
      vs = { id: r.vs, name: o.name, match: match(order, theirs), winner: theirs[0], order: theirs, clash: Math.abs(clash.mine - clash.theirs) >= 2 ? clash : null };
    }
  }
  const agree = crowd ? match(order, crowd) : null;
  return {
    id: r.id, name: r.name, userId: r.user_id,
    list: { id: r.list_id, title: r.title, items: r.items, players: r.players, author: r.author, authorId: r.author_id },
    order, tiers: r.tiers, agree, hotTake, badge: badge(agree, order, r.rounds), vs,
    grid: grid(r.title, r.items, order, r.tiers),
  };
}

export async function myPlays(user: User) {
  const rows = await q(
    `select p.id, p.ranking, l.title, l.items from plays p join lists l on l.id = p.list_id
     where p.user_id = $1 and not l.hidden order by p.created_at desc limit 50`,
    [user.id],
  );
  return rows.map((r) => ({ id: r.id as string, title: r.title as string, winner: r.items[r.ranking[0]] as Item }));
}

// --- the daily list ---------------------------------------------------------------------------

/** A play counts for a day if it was saved then, or within half an hour after: people start just before midnight. */
const ON_THE_DAY = "(p.created_at at time zone 'utc') >= d.day and (p.created_at at time zone 'utc') < d.day + interval '24 hours 30 minutes'";

/** Everyone gets the same list each UTC day, drawn from lists an admin has featured. */
export async function getDaily(viewer?: User | null): Promise<Daily | null> {
  // If today's list was hidden, make room for another.
  await q("delete from dailies d using lists l where l.id = d.list_id and l.hidden and d.day = (now() at time zone 'utc')::date");
  await q(
    `insert into dailies (day, list_id)
     select (now() at time zone 'utc')::date, l.id from lists l
       left join (select list_id, max(day) as used from dailies group by list_id) d on d.list_id = l.id
     where l.featured and not l.hidden and not exists (select 1 from dailies where day = (now() at time zone 'utc')::date)
     order by d.used nulls first, md5(l.id || (now() at time zone 'utc')::date::text) limit 1
     on conflict do nothing`,
  );
  const [r] = await q(
    `select l.id, l.title, l.items, l.players, u.name as author, d.day::text as day,
       (select count(distinct p.user_id)::int from plays p where p.list_id = l.id and ${ON_THE_DAY}) as today,
       (select p.id from plays p where p.list_id = l.id and p.user_id = $1 and ${ON_THE_DAY} order by p.created_at desc limit 1) as played
     from dailies d join lists l on l.id = d.list_id join users u on u.id = l.user_id
     where d.day = (now() at time zone 'utc')::date and not l.hidden`,
    [viewer?.id ?? ""],
  );
  if (!r) return null;
  let streak = 0;
  if (viewer) {
    const days = await q(
      `select distinct (d.day)::text as day from dailies d join plays p on p.list_id = d.list_id and ${ON_THE_DAY}
       where p.user_id = $1 order by 1 desc limit 400`,
      [viewer.id],
    );
    const today = Date.parse(r.day);
    const ago = days.map((x) => Math.round((today - Date.parse(x.day)) / 86_400_000));
    let want = ago[0] === 1 ? 1 : 0;
    for (const a of ago) if (a === want) { streak++; want++; } else break;
  }
  return { list: toCard(r), endsAt: new Date(Date.parse(r.day) + 86_400_000).toISOString(), playersToday: r.today, streak, played: r.played ?? null };
}

// --- safety ---------------------------------------------------------------------------------

export async function report(user: User, body: any) {
  const kind = body?.kind === "user" ? "user" : "list";
  const id = clean(body?.id, 20);
  const [exists] = await q(`select 1 from ${kind === "user" ? "users" : "lists"} where id = $1`, [id]);
  if (!exists) throw new Oops(404, "That's already gone.");
  await q("insert into reports (target, reporter_id, reason) values ($1, $2, $3) on conflict do nothing", [
    `${kind}:${id}`, user.id, clean(body?.reason, 300) || "unspecified",
  ]);
  if (kind === "list") {
    const [{ n }] = await q("select count(*)::int as n from reports where target = $1", [`list:${id}`]);
    // Featured lists were checked by an admin, so a few accounts can't take the daily away from everyone.
    if (n >= REPORTS_TO_HIDE) await q("update lists set hidden = true where id = $1 and not featured", [id]);
  }
}

export async function block(user: User, body: any) {
  const id = clean(body?.id, 20);
  if (id === user.id) throw new Oops(400, "You can't block yourself.");
  await q("insert into blocks (user_id, blocked_id) select $1, id from users where id = $2 on conflict do nothing", [user.id, id]);
}

export const openReports = () =>
  q(`select r.target, count(*)::int as reports, array_agg(r.reason) as reasons, max(l.title) as title, bool_or(l.hidden) as hidden
     from reports r left join lists l on r.target = 'list:' || l.id group by r.target order by 2 desc limit 200`);

export async function moderate(body: any) {
  const id = clean(body?.id, 20);
  if (body?.action === "hide") await q("update lists set hidden = true where id = $1", [id]);
  else if (body?.action === "restore") {
    await q("update lists set hidden = false where id = $1", [id]);
    await q("delete from reports where target = $1", [`list:${id}`]);
  } else if (body?.action === "feature" || body?.action === "unfeature")
    await q("update lists set featured = $2 where id = $1", [id, body.action === "feature"]);
  else if (body?.action === "delete-user") await q("delete from users where id = $1", [id]);
  else throw new Oops(400, "Unknown action.");
}

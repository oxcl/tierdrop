import { randomBytes, randomInt } from "node:crypto";
import { q, tx, type Query } from "./db.ts";
import { type GameId, type Question, type Round, evidence, fit, maxRounds, next, progress, rank, rng, tiers, validRound } from "./engine.ts";
import { type User, Oops, clean, grid, limit, newId, renameUser, savePlay } from "./store.ts";
import type { GroupResult, Item, Party, Verdict } from "./types.ts";

/**
 * Live parties: everyone answers the same cards at the same time.
 *
 * There is no background job. Whoever polls or answers first after a card is over moves the party
 * on, holding a lock on its row, so it works on any host and a deserted party simply stops.
 */

export const MAX_PLAYERS = 12;
/** Fewer than playing alone, because every card brings in several opinions. */
const CARDS = 10;
const SHOW_MS = 5000;
/** Slow connections get this long after the countdown hits zero. */
const GRACE_MS = 1500;
/** Someone who hasn't polled for this long isn't waited for. */
const AWAY = "12 seconds";
const TIME_MS: Record<GameId | "final", number> = { duel: 14_000, tug: 18_000, best: 25_000, slot: 20_000, tier: 14_000, king: 25_000, blitz: 7_000, blind: 35_000, final: 16_000 };
const FACES = ["🦊", "🐸", "🐼", "🦄", "🐙", "🐯", "🐧", "🦁", "🐨", "🐷", "🐰", "🐵"];
// No vowels, so no accidental words, and nothing that looks like something else.
const LETTERS = "BCDFGHJKMNPQRSTVWXZ";

type Answers = Record<string, number[]>;
type Card = Question;

// --- comparing answers -------------------------------------------------------------------------

/** How alike two answers to the same card are, 0..1. */
export function alike(g: Question["g"], i: number[], a: number[], b: number[]): number {
  if (g === "tier") return Math.max(0, 1 - Math.abs(a[0] - b[0]) / 2);
  const sides = (x: number[]) => {
    const net = new Map<string, number>();
    for (const { x: p, y: o, p: win } of evidence([{ g, i, a: x }]).pairs)
      net.set(p < o ? `${p},${o}` : `${o},${p}`, Math.abs(win - 0.5) < 0.04 ? 0 : Math.sign(win - 0.5) * (p < o ? 1 : -1));
    return net;
  };
  const [x, y] = [sides(a), sides(b)];
  let same = 0;
  let all = 0;
  // A pair only one of them compared says nothing about whether they agree.
  for (const [k, v] of x) if (y.has(k)) { all++; same += 1 - Math.abs(v - y.get(k)!) / 2; }
  return all ? same / all : 0.5;
}

/** The answer closest to everybody's. Ties go to what the group already seemed to think. */
export function typical(q: Question, answers: number[][], belief: number[]): number[] {
  const leaning = (a: number[]) => evidence([{ ...q, a }]).pairs.reduce((s, { x, y, p, w }) => s + w * (p - 0.5) * (belief[x] - belief[y]), 0);
  return answers
    .map((a) => ({ a, close: Math.round(answers.reduce((s, b) => s + alike(q.g, q.i, a, b), 0) * 1e6), lean: leaning(a) }))
    .sort((x, y) => y.close - x.close || y.lean - x.lean)[0].a;
}

/** Everyone's answers as rounds for the engine. The final comes last and is decided by majority. */
function pool(cards: Card[], answers: Answers[], n: number): Round[] {
  const out: Round[] = [];
  cards.forEach((c, k) => {
    const all = Object.values(answers[k] ?? {});
    if (c.g !== "final") return void out.push(...all.map((a) => ({ ...c, a })));
    const belief = fit(n, out).mean;
    const voted = all.length ? typical(c, all, belief) : [belief[c.i[0]] >= belief[c.i[1]] ? 0 : 1];
    out.push(...all.map((a) => ({ g: "duel" as const, i: c.i, a })), { ...c, a: voted });
  });
  return out;
}

/** One typical round per card, which is what decides the next card and how far along we are. */
function consensus(cards: Card[], answers: Answers[], n: number): Round[] {
  const out: Round[] = [];
  cards.forEach((c, k) => {
    const all = Object.values(answers[k] ?? {});
    if (all.length) out.push({ ...c, a: typical(c, all, fit(n, out).mean) });
  });
  return out;
}

const cardsFor = (n: number) => Math.min(CARDS, maxRounds(n));

export function nextCard(n: number, games: GameId[], cards: Card[], answers: Answers[], seed: number): Question | null {
  if (cards.some((c) => c.g === "final")) return null;
  const rand = rng(seed + cards.length);
  const all = pool(cards, answers, n);
  const asked = cards.length < cardsFor(n) ? next(n, games, consensus(cards, answers, n), rand) : null;
  if (asked && asked.g !== "final") return asked;
  const [x, y] = rank(n, all);
  return { g: "final", i: rand() < 0.5 ? [x, y] : [y, x] };
}

// --- what a card's result says -----------------------------------------------------------------

const list = (names: string[]) => (names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

export function verdict(c: Card, answers: Answers, items: Item[], names: Map<string, string>): Verdict {
  const groups = new Map<string, Verdict["picks"][number]>();
  const add = (key: string, who: string, label: string, item: number | null, tier: number | null = null) => {
    const g = groups.get(key) ?? { label, item, tier, who: [] };
    g.who.push(who);
    groups.set(key, g);
  };
  const { g, i } = c;
  const name = (k: number) => items[k].name;
  for (const [who, a] of Object.entries(answers)) {
    if (!names.has(who)) continue;
    if (g === "tier") add(`${a[0]}`, who, ["Legendary", "Great", "Fine", "Meh", "Nope"][a[0]], null, a[0]);
    else if (g === "slot") add(`${a[0]}`, who, a[0] === 0 ? "Best of the lot" : a[0] === 3 ? "Worst of the lot" : `Just above ${name(i[a[0] + 1])}`, null);
    else if (g === "blitz" && a[0] < 0) add("slow", who, "Too slow", null);
    else if (g === "tug" && Math.abs(a[0]) < 8) add("even", who, "On the fence", null);
    else {
      let top = 0;
      if (g === "tug") top = a[0] < 0 ? 0 : 1;
      else if (g === "king") a.forEach((took, k) => { if (took) top = k + 1; });
      else if (g === "blind") top = a.indexOf(0);
      else top = a[0];
      add(`i${i[top]}`, who, name(i[top]), i[top]);
    }
  }
  // In list order first, so that equal groups always come out the same way round.
  const picks = [...groups].sort(([x, p], [y, r]) => r.who.length - p.who.length || (x < y ? -1 : 1)).map(([, p]) => p);
  const voters = picks.reduce((s, p) => s + p.who.length, 0);
  const real = picks.filter((p) => p.label !== "Too slow" && p.label !== "On the fence");
  const lone = picks.filter((p) => p.who.length === 1);
  const say = (mood: Verdict["mood"], text: string) => ({ mood, text, picks });
  if (!voters) return say("cry", "Nobody answered. Anyone there?");
  if (!real.length) return say("cry", picks[0].label === "Too slow" ? "All of you froze!" : "Not a single opinion in the room");
  if (voters === 1) return say("smug", `Only ${names.get(picks[0].who[0])} had an opinion`);
  if (picks.length === 1) return say("wow", voters === 2 ? "Great minds!" : "Everyone agrees. Spooky.");
  if (voters > 2 && picks.length === 2 && lone.length === 1) return say("wow", `${names.get(lone[0].who[0])} against the world!`);
  if (picks.length === voters) return say("cry", voters === 2 ? "You two disagree" : "Total chaos. Nobody agrees.");
  if (picks[0].who.length === picks[1].who.length) return say("smug", "Split down the middle");
  return say("happy", `Most of you: ${picks[0].label}`);
}

// --- the end -----------------------------------------------------------------------------------

type Stored = { order: number[]; tiers: number[]; players: { id: string; face: number; sync: number | null }[]; pairs: { a: string; b: string; match: number }[] };

/** The group's ranking, and who thinks alike. Cards that only one of two people answered don't count. */
export function settle(n: number, cards: Card[], answers: Answers[], people: { id: string; face: number }[]): Stored {
  const rounds = pool(cards, answers, n);
  const f = fit(n, rounds);
  const order = rank(n, rounds, f);
  const last = rounds.find((r) => r.g === "final");
  if (last) {
    const win = last.i[last.a[0]];
    order.splice(order.indexOf(win), 1);
    order.unshift(win);
  }
  const share = (score: (k: number) => number | null) => {
    const all = cards.map((_, k) => score(k)).filter((x) => x !== null);
    return all.length < 3 ? null : Math.round((100 * all.reduce((s, x) => s + x, 0)) / all.length);
  };
  const compare = (a: string, b: string) => share((k) => (answers[k]?.[a] && answers[k][b] ? alike(cards[k].g, cards[k].i, answers[k][a], answers[k][b]) : null));
  const pairs = people.flatMap((a, k) => people.slice(k + 1).flatMap((b) => { const match = compare(a.id, b.id); return match === null ? [] : [{ a: a.id, b: b.id, match }]; }));
  const players = people.map(({ id, face }) => {
    const mine = pairs.filter((p) => p.a === id || p.b === id);
    return { id, face, sync: mine.length ? Math.round(mine.reduce((s, p) => s + p.match, 0) / mine.length) : null };
  });
  return { order, tiers: tiers(order, f.mean), players, pairs: pairs.sort((x, y) => y.match - x.match) };
}

function awards(d: Stored, names: Map<string, string>): GroupResult["awards"] {
  const pairs = d.pairs.filter((p) => names.has(p.a) && names.has(p.b));
  const two = (p: Stored["pairs"][number]) => `${names.get(p.a)} and ${names.get(p.b)}`;
  if (!pairs.length) return [];
  const best = pairs[0];
  const worst = pairs[pairs.length - 1];
  if (pairs.length === 1) {
    const line = best.match >= 85 ? "Basically the same person." : best.match >= 65 ? "You'd survive a road trip." : best.match >= 45 ? "This could get heated." : "How are you even friends?";
    return [{ icon: best.match >= 65 ? "💞" : "🌶️", title: `${best.match}% match`, line }];
  }
  const out = [{ icon: "💞", title: "Soulmates", line: `${two(best)}, ${best.match}% alike` }];
  if (worst.match < best.match) out.push({ icon: "⚔️", title: "Sworn enemies", line: `${two(worst)}, only ${worst.match}% alike` });
  const ranked = d.players.filter((p) => p.sync !== null && names.has(p.id)).sort((x, y) => y.sync! - x.sync!);
  if (ranked.length > 2 && ranked[0].sync! > ranked[ranked.length - 1].sync!) {
    out.push({ icon: "🔮", title: "Mind reader", line: `${names.get(ranked[0].id)} agreed with the group the most` });
    out.push({ icon: "🐺", title: "Lone wolf", line: `${names.get(ranked[ranked.length - 1].id)} did their own thing` });
  }
  return out;
}

/** Names as shown: two people called Sam become Sam and Sam 2. */
function naming(rows: { id: string; name: string }[]): Map<string, string> {
  const seen = new Map<string, number>();
  return new Map(rows.map(({ id, name }) => {
    const k = (seen.get(name.toLowerCase()) ?? 0) + 1;
    seen.set(name.toLowerCase(), k);
    return [id, k > 1 ? `${name} ${k}` : name];
  }));
}

export async function getGroup(id: string): Promise<GroupResult | null> {
  const [r] = await q(
    `select g.id, g.data, l.id as list_id, l.title, l.items, l.players, l.user_id as author_id, u.name as author
     from group_results g join lists l on l.id = g.list_id join users u on u.id = l.user_id where g.id = $1 and not l.hidden`,
    [id],
  );
  if (!r) return null;
  const d: Stored = r.data;
  // Only ids are stored, so people who delete their account disappear from here too.
  const found = await q<{ id: string; name: string }>("select id, name from users where id = any($1::text[])", [d.players.map((p) => p.id)]);
  const names = naming(d.players.flatMap((p) => found.find((x) => x.id === p.id) ?? []));
  const all = [...names.values()];
  return {
    id: r.id, name: all.length > 3 ? `${all[0]}, ${all[1]} & ${all.length - 2} more` : all.length > 1 ? `${all.slice(0, -1).join(", ")} & ${all[all.length - 1]}` : (all[0] ?? "Guest"),
    list: { id: r.list_id, title: r.title, items: r.items, players: r.players, author: r.author, authorId: r.author_id },
    order: d.order, tiers: d.tiers, agree: null, hotTake: null, vs: null,
    badge: { title: "", line: "" }, grid: grid(r.title, r.items, d.order, d.tiers),
    players: d.players.filter((p) => names.has(p.id)).map((p) => ({ name: names.get(p.id)!, face: FACES[p.face], sync: p.sync })),
    awards: awards(d, names),
  };
}

// --- rooms -------------------------------------------------------------------------------------

const code = () => Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
const tidy = (c: unknown) => clean(c, 12).toUpperCase().replace(/[^A-Z]/g, "");

async function named(user: User, name: unknown): Promise<void> {
  const want = clean(name, 24);
  if (!want || want.toLowerCase() === "guest") throw new Oops(400, "Pick a name, so people know who they're up against.");
  if (want !== user.name) await renameUser(user, want);
}

/** Adds a player, or brings back one who left. */
async function seat(q: Query, room: string, user: User) {
  const rows = await q("select user_id, face, seat, gone, kicked from party_players where code = $1 order by seat", [room]);
  const old = rows.find((r) => r.user_id === user.id);
  if (old?.kicked) throw new Oops(403, "The host removed you from this party.");
  if (!old || old.gone) if (rows.filter((r) => !r.gone).length >= MAX_PLAYERS) throw new Oops(400, `This party is full. ${MAX_PLAYERS} is the most that fit.`);
  // Taken faces include people who left, unless there are none to spare.
  const used = new Set((rows.length < FACES.length ? rows : rows.filter((r) => !r.gone && r.user_id !== user.id)).map((r) => r.face));
  const free = FACES.map((_, k) => k).filter((k) => !used.has(k));
  if (old) await q("update party_players set gone = false, seen_at = now(), face = $3 where code = $1 and user_id = $2", [room, user.id, used.has(old.face) && old.gone && rows.length >= FACES.length ? free[0] : old.face]);
  else await q("insert into party_players (code, user_id, seat, face) values ($1, $2, $3, $4)", [room, user.id, (rows.at(-1)?.seat ?? -1) + 1, free[randomBytes(1)[0] % free.length]]);
}

export async function createParty(user: User, body: any): Promise<string> {
  await named(user, body?.name);
  await limit("parties", user, 60);
  await q("delete from parties where updated_at < now() - interval '6 hours'");
  for (let k = 0; k < 20; k++) {
    const room = code();
    const made = await tx(async (q) => {
      const rows = await q(
        "insert into parties (code, user_id, list_id, seed) select $1, $2, id, $4 from lists where id = $3 and not hidden on conflict do nothing returning code",
        [room, user.id, clean(body?.listId, 20), randomInt(2 ** 30)],
      );
      if (rows.length) await seat(q, room, user);
      return rows.length > 0;
    });
    if (made) return room;
    const [there] = await q("select 1 from lists where id = $1 and not hidden", [clean(body?.listId, 20)]);
    if (!there) throw new Oops(404, "This list is gone.");
  }
  throw new Oops(429, "Too many parties right now. Try again in a minute.");
}

type Row = { code: string; user_id: string; list_id: string; phase: Party["phase"]; cards: Card[]; seed: number; left: number; result_id: string | null; title: string; items: Item[]; games: GameId[]; hidden: boolean; players: number; author: string; author_id: string };
type Seat = { id: string; name: string; face: number; here: boolean; gone: boolean; play_id: string | null; stale: boolean };

async function load(q: Query, room: string, lock = false): Promise<Row> {
  // Locked on its own first: the joined rows must not be locked with it.
  if (lock) await q("select 1 from parties where code = $1 for update", [room]);
  const [p] = await q<Row>(
    `select p.*, (extract(epoch from p.deadline - now()) * 1000)::int as left, l.title, l.items, l.games, l.hidden, l.players, l.user_id as author_id, u.name as author
     from parties p join lists l on l.id = p.list_id join users u on u.id = l.user_id where p.code = $1`,
    [room],
  );
  if (!p || p.hidden) throw new Oops(404, "No party with that code. It may be over.");
  return p;
}

const seats = (q: Query, room: string) =>
  q<Seat>(
    `select u.id, u.name, s.face, s.gone, s.play_id, not s.gone and s.seen_at > now() - interval '${AWAY}' as here, s.seen_at < now() - interval '3 seconds' as stale
     from party_players s join users u on u.id = s.user_id where s.code = $1 order by s.seat`,
    [room],
  );

async function answersFor(q: Query, room: string, count: number): Promise<Answers[]> {
  const out: Answers[] = Array.from({ length: count }, () => ({}));
  for (const r of await q("select n, user_id, a from party_answers where code = $1", [room])) if (out[r.n]) out[r.n][r.user_id] = r.a;
  return out;
}

/** If the host wandered off, the longest-standing player who's still here takes over. */
const hostOf = (p: Row, all: Seat[]) => (all.find((s) => s.id === p.user_id && s.here) ?? all.find((s) => s.here) ?? all.find((s) => s.id === p.user_id) ?? all[0])?.id ?? p.user_id;

const isOver = (p: Row, all: Seat[], done: Set<string>) =>
  (p.phase === "play" || p.phase === "show") && (p.left <= 0 || (p.phase === "play" && all.some((s) => s.here) && all.every((s) => !s.here || done.has(s.id))));

async function ask(q: Query, p: Row, card: Question) {
  await q("update parties set phase = 'play', cards = $2::jsonb, deadline = now() + $3 * interval '1 millisecond', updated_at = now() where code = $1", [
    p.code, JSON.stringify([...p.cards, card]), TIME_MS[card.g] + GRACE_MS,
  ]);
}

/** Moves on if this card is over. Safe to call from everyone at once: only one of them gets to do it. */
async function advance(room: string) {
  await tx(async (q) => {
    const p = await load(q, room, true);
    const all = await seats(q, room);
    const answers = await answersFor(q, room, p.cards.length);
    if (!isOver(p, all, new Set(Object.keys(answers.at(-1) ?? {})))) return;
    if (p.phase === "play") return void (await q("update parties set phase = 'show', deadline = now() + $2 * interval '1 millisecond', updated_at = now() where code = $1", [room, SHOW_MS]));
    const n = p.items.length;
    const card = nextCard(n, p.games, p.cards, answers, p.seed);
    if (card) return ask(q, p, card);

    // Locked before anything refers to it, or two parties finishing the same list would wait for each other.
    await q("select 1 from lists where id = $1 for update", [p.list_id]);
    const people = all.filter((s) => answers.some((a) => a[s.id]));
    const id = newId();
    await q("insert into group_results (id, list_id, data) values ($1, $2, $3::jsonb)", [id, p.list_id, JSON.stringify(settle(n, p.cards, answers, people))]);
    // Everyone who saw it through also gets a result of their own.
    for (const s of people) {
      const rounds = p.cards.flatMap((c, k) => (answers[k][s.id] ? [{ ...c, a: answers[k][s.id] }] : []));
      if (rounds.length < 3 || rounds[rounds.length - 1].g !== "final") continue;
      await q("update party_players set play_id = $3 where code = $1 and user_id = $2", [room, s.id, await savePlay(q, s, { listId: p.list_id, rounds })]);
    }
    await q("update parties set phase = 'end', deadline = null, result_id = $2, updated_at = now() where code = $1", [room, id]);
  });
}

/** Whoever is asking, as far as the host in front of us can tell. */
export const ipOf = (h: Headers) => h.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";

const misses: Map<string, number[]> = ((globalThis as any).partyMisses ??= new Map());

/** Codes are short, so guessing them has to be slow. People already in the party are never held up by a guesser on the same network. */
export async function guarded<T>(ip: string, user: User | null, raw: string, work: () => Promise<T>): Promise<T> {
  const recent = (misses.get(ip) ?? []).filter((t) => Date.now() - t < 600_000);
  if (recent.length >= 40) {
    const [seated] = user ? await q("select 1 from party_players where code = $1 and user_id = $2 and not gone", [tidy(raw), user.id]) : [];
    if (!seated) throw new Oops(429, "Too many wrong codes. Try again in ten minutes.");
  }
  try {
    return await work();
  } catch (e) {
    if (e instanceof Oops && e.status === 404) {
      if (misses.size > 10_000) misses.clear();
      misses.set(ip, [...recent, Date.now()]);
    }
    throw e;
  }
}

export async function getParty(raw: string, user: User | null): Promise<Party> {
  const room = tidy(raw);
  let p = await load(q, room);
  let all = await seats(q, room);
  let me = all.find((s) => s.id === user?.id && !s.gone);
  if (me?.stale) {
    await q("update party_players set seen_at = now() where code = $1 and user_id = $2", [room, me.id]);
    all = await seats(q, room);
  }
  let answers = await answersFor(q, room, p.cards.length);
  if (me && isOver(p, all, new Set(Object.keys(answers.at(-1) ?? {})))) {
    await advance(room);
    [p, all] = [await load(q, room), await seats(q, room)];
    me = all.find((s) => s.id === user?.id && !s.gone);
    answers = await answersFor(q, room, p.cards.length);
  }
  const now = answers.at(-1) ?? {};
  const card = p.cards.at(-1) ?? null;
  const live = p.phase === "play" || p.phase === "show";
  const names = naming(all);
  const time = p.phase === "show" ? SHOW_MS : card ? TIME_MS[card.g] : 0;
  const n = p.items.length;
  return {
    code: p.code, round: p.seed % 1000, phase: p.phase, n: Math.max(0, p.cards.length - 1),
    progress: p.phase === "end" || card?.g === "final" ? 1 : live ? Math.min(0.95, Math.max(p.cards.length / (cardsFor(n) + 1), progress(n, consensus(p.cards, answers, n)))) : 0,
    left: live ? Math.max(0, p.left - (p.phase === "play" ? GRACE_MS : 0)) : 0, time,
    hostId: hostOf(p, all), you: me?.id ?? null,
    list: { id: p.list_id, title: p.title, items: p.items, players: p.players, author: p.author, authorId: p.author_id },
    players: all.filter((s) => !s.gone).map((s) => ({ id: s.id, name: names.get(s.id)!, face: FACES[s.face], here: s.here, done: !!now[s.id] })),
    // The cards are for the people playing: a passer-by with the code only sees who's in.
    question: live && me ? card : null,
    verdict: p.phase === "show" && me && card ? verdict(card, now, p.items, new Map(all.filter((s) => !s.gone).map((s) => [s.id, names.get(s.id)!]))) : null,
    result: p.phase === "end" && p.result_id && me ? await getGroup(p.result_id) : null,
    playId: p.phase === "end" ? (me?.play_id ?? null) : null,
  };
}

export async function joinParty(user: User, raw: string, body: any): Promise<Party> {
  const room = tidy(raw);
  await load(q, room);
  await named(user, body?.name);
  await tx(async (q) => {
    await load(q, room, true);
    await seat(q, room, user);
  });
  return getParty(room, user);
}

export async function answerParty(user: User, raw: string, body: any): Promise<Party> {
  const room = tidy(raw);
  await tx(async (q) => {
    const p = await load(q, room, true);
    const card = p.cards.at(-1);
    // Too late isn't an error: they just see how the card went.
    if (p.phase !== "play" || !card || body?.n !== p.cards.length - 1) return;
    const [me] = await q("update party_players set seen_at = now() where code = $1 and user_id = $2 and not gone returning 1", [room, user.id]);
    if (!me) throw new Oops(403, "You're not in this party.");
    if (!validRound(p.items.length, { ...card, a: body?.a })) throw new Oops(400, "That answer doesn't fit this card.");
    await q("insert into party_answers (code, n, user_id, a) values ($1, $2, $3, $4::jsonb) on conflict do nothing", [room, body.n, user.id, JSON.stringify(body.a)]);
  });
  return getParty(room, user);
}

/** What the host can do: start, go back to the lobby, change the list, remove someone. */
export async function hostParty(user: User, raw: string, body: any): Promise<Party> {
  const room = tidy(raw);
  await tx(async (q) => {
    const p = await load(q, room, true);
    const all = await seats(q, room);
    if (hostOf(p, all) !== user.id) throw new Oops(403, "Only the host can do that.");
    switch (body?.do) {
      case "start": {
        if (p.phase !== "lobby") return;
        if (all.filter((s) => s.here).length < 2) throw new Oops(400, "You need at least two people.");
        return ask(q, p, nextCard(p.items.length, p.games, [], [], p.seed)!);
      }
      case "again":
      case "list": {
        if (p.phase !== (body.do === "again" ? "end" : "lobby") && p.phase !== "end") return;
        const id = body.do === "list" ? clean(body?.listId, 20) : p.list_id;
        const [there] = await q("select 1 from lists where id = $1 and not hidden", [id]);
        if (!there) throw new Oops(404, "This list is gone.");
        await q("delete from party_answers where code = $1", [room]);
        await q("update party_players set play_id = null where code = $1", [room]);
        return void (await q("update parties set phase = 'lobby', cards = '[]', deadline = null, result_id = null, list_id = $2, seed = $3, updated_at = now() where code = $1", [room, id, randomInt(2 ** 30)]));
      }
      case "kick":
        if (body?.id !== user.id) await q("update party_players set gone = true, kicked = true where code = $1 and user_id = $2", [room, clean(body?.id, 20)]);
        return;
      default:
        throw new Oops(400, "Unknown action.");
    }
  });
  return getParty(room, user);
}

export async function leaveParty(user: User, raw: string) {
  await q("update party_players set gone = true where code = $1 and user_id = $2", [tidy(raw), user.id]);
}


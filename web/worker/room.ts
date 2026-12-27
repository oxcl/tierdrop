import { DurableObject } from "cloudflare:workers";
import { type GameId, type Question, progress, validRound } from "../lib/engine.ts";
import type { Item, Party } from "../lib/types.ts";
import { batch, q } from "./db.ts";
import { type Answers, FACES, cardsFor, consensus, getGroup, naming, nextCard, settle, verdict } from "./party.ts";
import { type User, Oops, clean, limit, newId, renameUser, savePlay } from "./store.ts";

const MAX_PLAYERS = 12;
const SHOW_MS = 5000;
/** Slow connections get this long after the countdown hits zero. */
const GRACE_MS = 1500;
/** Someone who hasn't asked for this long isn't waited for. */
const AWAY_MS = 12_000;
/** A party nobody touches for this long is over. */
const STALE_MS = 6 * 3_600_000;
const TIME_MS: Record<GameId | "final", number> = { duel: 14_000, tug: 18_000, best: 25_000, slot: 20_000, tier: 14_000, king: 25_000, blitz: 7_000, blind: 35_000, final: 16_000 };
// No vowels, so no accidental words, and nothing that looks like something else.
const LETTERS = "BCDFGHJKMNPQRSTVWXZ";

type Seat = { id: string; name: string; face: number; seen: number; gone: boolean; kicked: boolean; play: string | null };
type Live = {
  code: string; host: string; seed: number; phase: Party["phase"]; cards: Question[]; answers: Answers[]; deadline: number;
  result: string | null; seats: Seat[]; list: Party["list"]; games: GameId[]; touched: number;
};
/** Errors lose their type on the way out of a Durable Object, so refusals travel as values. */
type Reply = { party: Party } | { no: string; status: Oops["status"] };

const random = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n;

async function listFor(id: string): Promise<Pick<Live, "list" | "games"> | null> {
  const [l] = await q("select l.*, u.name as author from lists l join users u on u.id = l.user_id where l.id = ? and l.hidden = 0", id);
  return l ? { list: { id: l.id, title: l.title, items: JSON.parse(l.items) as Item[], players: l.players, author: l.author, authorId: l.user_id }, games: JSON.parse(l.games) } : null;
}

/**
 * One live party. Everyone in it talks to this one object, wherever they are, and it handles them one at a time.
 *
 * There is no background job. Whoever asks or answers first after a card is over moves the party on, so a deserted party simply stops.
 */
export class Room extends DurableObject<Env> {
  private live: Live | undefined = this.ctx.storage.kv.get<Live>("live");
  private line: Promise<unknown> = Promise.resolve();

  /** Waits for its turn, does the work, and answers with what [user] can see. */
  private run(user: User | null, work: () => Promise<void> | void): Promise<Reply> {
    const turn = this.line.then(async (): Promise<Reply> => {
      try {
        await work();
        return { party: await this.view(user) };
      } catch (e) {
        if (e instanceof Oops) return { no: e.message, status: e.status };
        throw e;
      }
    });
    this.line = turn.catch(() => {});
    return turn;
  }

  private get now() { return Date.now(); }
  private get room(): Live {
    if (!this.live || this.now - this.live.touched > STALE_MS) throw new Oops(404, "No party with that code. It may be over.");
    return this.live;
  }
  private save() {
    this.live!.touched = this.now;
    this.ctx.storage.kv.put("live", this.live!);
  }
  async alarm() {
    const left = this.live ? this.live.touched + STALE_MS - this.now : 0;
    if (left > 0) return void (await this.ctx.storage.setAlarm(this.now + left));
    this.live = undefined;
    await this.ctx.storage.deleteAll();
  }

  /** Opens a party, unless this code is taken. */
  async open(code: string, user: User, listId: string): Promise<boolean> {
    if (this.live && this.now - this.live.touched <= STALE_MS) return false;
    const found = await listFor(listId);
    if (!found) return false;
    this.live = { code, host: user.id, seed: random(2 ** 30), phase: "lobby", cards: [], answers: [], deadline: 0, result: null, seats: [], touched: this.now, ...found };
    this.sit(user);
    this.save();
    await this.ctx.storage.setAlarm(this.now + STALE_MS);
    return true;
  }

  look(user: User | null) { return this.run(user, () => {}); }

  join(user: User) {
    return this.run(user, () => { this.sit(user); this.save(); });
  }

  answer(user: User, body: { n: unknown; a: unknown }) {
    return this.run(user, () => {
      const r = this.room;
      const card = r.cards.at(-1);
      // Too late isn't an error: they just see how the card went.
      if (r.phase !== "play" || !card || body.n !== r.cards.length - 1) return;
      const me = this.seatOf(user);
      if (!me) throw new Oops(403, "You're not in this party.");
      const round = { ...card, a: body.a as number[] };
      if (!validRound(r.list.items.length, round)) throw new Oops(400, "That answer doesn't fit this card.");
      me.seen = this.now;
      r.answers[r.cards.length - 1][user.id] ??= round.a;
      this.save();
    });
  }

  /** What the host can do: start, go back to the lobby, change the list, remove someone. */
  host(user: User, body: { do: unknown; id: string; listId: string }) {
    return this.run(user, async () => {
      const r = this.room;
      if (this.hostId !== user.id) throw new Oops(403, "Only the host can do that.");
      if (body.do === "start") {
        if (r.phase !== "lobby") return;
        if (r.seats.filter((s) => this.here(s)).length < 2) throw new Oops(400, "You need at least two people.");
        this.ask(nextCard(r.list.items.length, r.games, [], [], r.seed)!);
      } else if (body.do === "again" || body.do === "list") {
        if (r.phase !== "end" && !(body.do === "list" && r.phase === "lobby")) return;
        const found = await listFor(body.do === "list" ? body.listId : r.list.id);
        if (!found) throw new Oops(404, "This list is gone.");
        Object.assign(r, { phase: "lobby", cards: [], answers: [], deadline: 0, result: null, seed: random(2 ** 30), ...found });
        for (const s of r.seats) s.play = null;
      } else if (body.do === "kick") {
        const them = r.seats.find((s) => s.id === body.id && s.id !== user.id);
        if (them) them.gone = them.kicked = true;
      } else throw new Oops(400, "Unknown action.");
      this.save();
    });
  }

  async leave(id: string) {
    const s = this.live?.seats.find((s) => s.id === id);
    if (s) { s.gone = true; this.save(); }
  }

  /** Removes every trace of someone who deleted their data. */
  async forget(id: string) {
    if (!this.live) return;
    this.live.seats = this.live.seats.filter((s) => s.id !== id);
    for (const a of this.live.answers) delete a[id];
    this.save();
  }

  /** Adds a player, or brings back one who left. */
  private sit(user: User) {
    const { seats } = this.room;
    const old = seats.find((s) => s.id === user.id);
    if (old?.kicked) throw new Oops(403, "The host removed you from this party.");
    if ((!old || old.gone) && seats.filter((s) => !s.gone).length >= MAX_PLAYERS) throw new Oops(400, `This party is full. ${MAX_PLAYERS} is the most that fit.`);
    // Taken faces include people who left, unless there are none to spare.
    const used = new Set((seats.length < FACES.length ? seats : seats.filter((s) => !s.gone && s.id !== user.id)).map((s) => s.face));
    const free = FACES.map((_, k) => k).filter((k) => !used.has(k));
    if (!old) return void seats.push({ id: user.id, name: user.name, face: free[random(free.length)], seen: this.now, gone: false, kicked: false, play: null });
    if (old.gone && used.has(old.face) && seats.length >= FACES.length) old.face = free[0];
    Object.assign(old, { gone: false, seen: this.now, name: user.name });
  }

  private here = (s: Seat) => !s.gone && this.now - s.seen < AWAY_MS;
  private seatOf = (user: User | null) => this.room.seats.find((s) => s.id === user?.id && !s.gone);

  /** If the host wandered off, the longest-standing player who's still here takes over. */
  private get hostId() {
    const { seats, host } = this.room;
    return (seats.find((s) => s.id === host && this.here(s)) ?? seats.find(this.here) ?? seats.find((s) => s.id === host) ?? seats[0])?.id ?? host;
  }

  private get over() {
    const r = this.room;
    if (r.phase !== "play" && r.phase !== "show") return false;
    if (this.now >= r.deadline) return true;
    const waiting = r.seats.filter(this.here);
    return r.phase === "play" && waiting.length > 0 && waiting.every((s) => r.answers.at(-1)![s.id]);
  }

  private ask(card: Question) {
    const r = this.room;
    r.cards.push(card);
    r.answers.push({});
    r.phase = "play";
    r.deadline = this.now + TIME_MS[card.g] + GRACE_MS;
  }

  /** Moves on from a card that's over. */
  private async advance() {
    const r = this.room;
    if (r.phase === "play") {
      r.phase = "show";
      r.deadline = this.now + SHOW_MS;
      return this.save();
    }
    // The list may have been taken down since the last card.
    if (!(await listFor(r.list.id))) {
      this.live = undefined;
      await this.ctx.storage.deleteAll();
      return;
    }
    const n = r.list.items.length;
    const card = nextCard(n, r.games, r.cards, r.answers, r.seed);
    if (card) { this.ask(card); return this.save(); }

    const people = r.seats.filter((s) => r.answers.some((a) => a[s.id]));
    const id = newId();
    await batch(["insert into group_results (id, list_id, data, created_at) values (?, ?, ?, ?)", id, r.list.id, JSON.stringify(settle(n, r.cards, r.answers, people)), this.now]);
    // Everyone who saw it through also gets a result of their own.
    await Promise.all(people.map(async (s) => {
      const rounds = r.cards.flatMap((c, k) => (r.answers[k][s.id] ? [{ ...c, a: r.answers[k][s.id] }] : []));
      if (rounds.length < 3 || rounds[rounds.length - 1].g !== "final") return;
      // One that can't be saved must not keep the others from their result.
      s.play = await savePlay(s, { listId: r.list.id, rounds }).catch((e) => { console.error(e); return null; });
    }));
    Object.assign(r, { phase: "end", result: id });
    this.save();
  }

  private async view(user: User | null): Promise<Party> {
    const me = this.seatOf(user);
    if (me && user) {
      me.seen = this.now;
      me.name = user.name;
      if (this.over) await this.advance();
    }
    const r = this.room;
    const now = r.answers.at(-1) ?? {};
    const card = r.cards.at(-1) ?? null;
    const live = r.phase === "play" || r.phase === "show";
    const names = naming(r.seats);
    const n = r.list.items.length;
    return {
      code: r.code, round: r.seed % 1000, phase: r.phase, n: Math.max(0, r.cards.length - 1),
      progress: r.phase === "end" || card?.g === "final" ? 1 : live ? Math.min(0.95, Math.max(r.cards.length / (cardsFor(n) + 1), progress(n, consensus(r.cards, r.answers, n)))) : 0,
      left: live ? Math.max(0, r.deadline - this.now - (r.phase === "play" ? GRACE_MS : 0)) : 0,
      time: r.phase === "show" ? SHOW_MS : card ? TIME_MS[card.g] : 0,
      hostId: this.hostId, you: me?.id ?? null, list: r.list,
      players: r.seats.filter((s) => !s.gone).map((s) => ({ id: s.id, name: names.get(s.id)!, face: FACES[s.face], here: this.here(s), done: !!now[s.id] })),
      // The cards are for the people playing: a passer-by with the code only sees who's in.
      question: live && me ? card : null,
      verdict: r.phase === "show" && me && card ? verdict(card, now, r.list.items, new Map(r.seats.filter((s) => !s.gone).map((s) => [s.id, names.get(s.id)!]))) : null,
      result: r.phase === "end" && r.result && me ? await getGroup(r.result) : null,
      playId: r.phase === "end" ? (me?.play ?? null) : null,
    };
  }
}

/** Counts things per visitor for a while, then forgets the visitor. */
export class Limiter extends DurableObject<Env> {
  /** How often this happened within [ms]. [add] counts it once more afterwards. */
  async hits(kind: string, ms: number, add: boolean): Promise<number> {
    const recent = (this.ctx.storage.kv.get<number[]>(kind) ?? []).filter((t) => Date.now() - t < ms);
    if (add) {
      this.ctx.storage.kv.put(kind, [...recent, Date.now()].slice(-200));
      await this.ctx.storage.setAlarm(Date.now() + 3_600_000);
    }
    return recent.length;
  }
  async alarm() { await this.ctx.storage.deleteAll(); }
}

// --- the way in ----------------------------------------------------------------------------------

const tidy = (c: unknown) => clean(c, 12).toUpperCase().replace(/[^A-Z]/g, "").slice(0, 8);
const limiter = (env: Env, ip: string) => env.LIMITS.getByName(ip);
const MISSES = 40;
const MISS_MS = 600_000;

export async function throttleSessions(env: Env, ip: string) {
  if ((await limiter(env, ip).hits("session", 3_600_000, true)) >= 60) throw new Oops(429, "Too many new players from here. Try again in an hour.");
}

/** Codes are short, so guessing them has to be slow. People already in the party are never held up by a guesser on the same network. */
async function enter(env: Env, ip: string, raw: string, joining: boolean, work: (room: DurableObjectStub<Room>, code: string) => Promise<Reply>, user: User | null): Promise<Party> {
  const code = tidy(raw);
  const room = env.ROOMS.getByName(code);
  const blocked = async () => (await limiter(env, ip).hits("miss", MISS_MS, false)) >= MISSES;
  const slow = new Oops(429, "Too many wrong codes. Try again in ten minutes.");
  if (joining && (await blocked())) {
    const there = await room.look(user) as Reply;
    if (!("party" in there) || !there.party.you) throw slow;
  }
  const r = await work(room, code);
  if ("party" in r && r.party.you) return r.party;
  if (await blocked()) throw slow;
  if ("party" in r) return r.party;
  if (r.status === 404) await limiter(env, ip).hits("miss", MISS_MS, true);
  throw new Oops(r.status, r.no);
}

async function named(user: User, name: unknown): Promise<User> {
  const want = clean(name, 24);
  if (!want || want.toLowerCase() === "guest") throw new Oops(400, "Pick a name, so people know who they're up against.");
  return want === user.name ? user : renameUser(user, want);
}

const remember = (user: User, code: string, host: boolean) => q("insert into seats (user_id, code, host, created_at) values (?, ?, ?, ?) on conflict do nothing", user.id, code, host ? 1 : 0, Date.now());

export async function createParty(env: Env, user: User, body: any): Promise<string> {
  const me = await named(user, body?.name);
  await limit("seats", user, 60);
  await q("delete from seats where created_at < ?", Date.now() - 2 * 86_400_000);
  const listId = clean(body?.listId, 20);
  if (!(await q("select 1 from lists where id = ? and hidden = 0", listId)).length) throw new Oops(404, "This list is gone.");
  for (let k = 0; k < 20; k++) {
    const code = Array.from({ length: 4 }, () => LETTERS[random(LETTERS.length)]).join("");
    if (!(await env.ROOMS.getByName(code).open(code, me, listId))) continue;
    await remember(user, code, true);
    return code;
  }
  throw new Oops(429, "Too many parties right now. Try again in a minute.");
}

export const getParty = (env: Env, ip: string, code: string, user: User | null) => enter(env, ip, code, false, (r) => r.look(user) as Promise<Reply>, user);

export async function joinParty(env: Env, ip: string, code: string, user: User, body: any): Promise<Party> {
  let me = user;
  return enter(env, ip, code, true, async (r, room) => {
    // A wrong code shouldn't change anyone's name.
    const there = await r.look(null) as Reply;
    if (!("party" in there)) return there;
    me = await named(user, body?.name);
    await remember(user, room, false);
    return r.join(me) as Promise<Reply>;
  }, user);
}
export const answerParty = (env: Env, ip: string, code: string, user: User, body: any) => enter(env, ip, code, false, (r) => r.answer(user, { n: body?.n, a: body?.a }) as Promise<Reply>, user);
export const hostParty = (env: Env, ip: string, code: string, user: User, body: any) => enter(env, ip, code, false, (r) => r.host(user, { do: body?.do, id: clean(body?.id, 20), listId: clean(body?.listId, 20) }) as Promise<Reply>, user);
export const leaveParty = (env: Env, code: string, user: User) => env.ROOMS.getByName(tidy(code)).leave(user.id);

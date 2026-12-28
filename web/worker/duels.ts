import { DUELS, type Post } from "../content/duels.ts";
import { type About, about, questions, sideBySide } from "../lib/about.ts";
import { type Face, type Who, WHO, face, rivals, together } from "../lib/people.ts";
import { TIERS } from "../lib/games.ts";
import { slugOf } from "../lib/names.ts";
import { ourSet } from "../lib/ours.ts";
import { q, batch } from "./db.ts";
import { sample } from "./sample.ts";
import { CROWD_MIN, Oops, type User } from "./store.ts";

/** Search engines only get to see a page once this many people have voted on it. Before that it says too little. */
export const ENOUGH = 20;

/** Both of a pair in the order they're kept in, or null if they never meet. */
export function pair(x: string, y: string): [Who, Who] | null {
  const [a, b] = [x, y].sort().map((s) => WHO.get(s));
  return a && b && together(a, b) ? [a, b] : null;
}

export type Votes = { a: number; b: number; /** Which one you voted for. */ mine: 0 | 1 | null };
export async function votesOf(a: string, b: string, user: User | null): Promise<Votes> {
  const [[d], [v]] = await Promise.all([
    q("select a_wins, n from duels where a = ? and b = ?", a, b),
    user ? q("select won from duel_votes where user_id = ? and a = ? and b = ?", user.id, a, b) : [],
  ]);
  return { a: d?.a_wins ?? 0, b: d ? d.n - d.a_wins : 0, mine: v ? (v.won ? 0 : 1) : null };
}

/** Counts a vote. Voting again changes it. */
export async function vote(user: User, body: any): Promise<Votes> {
  const both = pair(String(body?.a), String(body?.b));
  if (!both || (body.pick !== both[0].slug && body.pick !== both[1].slug)) throw new Oops(400, "Those two never meet.");
  const [a, b] = both.map((w) => w.slug);
  const won = body.pick === a ? 1 : 0;
  const day = today();
  await batch(
    ["insert into duels (a, b) values (?, ?) on conflict do nothing", a, b],
    [`update duels set a_wins = a_wins + ?4 - coalesce((select won from duel_votes where user_id = ?1 and a = ?2 and b = ?3), 0),
      n = n + not exists (select 1 from duel_votes where user_id = ?1 and a = ?2 and b = ?3) where a = ?2 and b = ?3`, user.id, a, b, won],
    // A changed vote counts on the day it was first given.
    [`insert into duel_days (a, b, day, a_wins, n) select ?2, ?3, coalesce(max(day), ?5), ?4 - coalesce(max(won), 0), count(*) = 0 from duel_votes where user_id = ?1 and a = ?2 and b = ?3
      on conflict do update set a_wins = a_wins + excluded.a_wins, n = n + excluded.n`, user.id, a, b, won, day],
    ["insert into duel_votes (user_id, a, b, won, day) values (?, ?, ?, ?, ?) on conflict do update set won = excluded.won", user.id, a, b, won, day],
  );
  return votesOf(a, b, user);
}

/** Something people said about somebody, in percent. The same thing has the same label for everyone. */
export type Fact = { label: string; pct: number };
/** A day (counted from 1970), and how many percent were for them. */
export type Day = { day: number; pct: number; n: number };
/** Everyone in a set who has enough votes, best first. */
export type Ranking = { id: string; title: string; of: number; rows: (Face & { pct: number })[] };
type Told = { facts: Fact[]; votes: number; /** S to D, in percent. */ tiers: number[] | null };

const today = () => Math.floor(Date.now() / 86_400_000);
const pct = (n: number, of: number) => Math.round((100 * n) / of);
export const DAYS = 30;

/** What came out of all the games these were in. */
async function told(all: Who[]): Promise<Told[]> {
  const [tallies, duels] = await Promise.all([
    q("select set_id, game, item, slot, n from tallies where set_id in (select value from json_each(?)) and game in ('mix', 'smash', 'rated', 'mini')", JSON.stringify([...new Set(all.flatMap((w) => w.sets.map((s) => s.id)))])),
    Promise.all(all.map(({ slug }) => q("select coalesce(sum(case when a = ?1 then a_wins else n - a_wins end), 0) as won, coalesce(sum(n), 0) as n from duels where a = ?1 or b = ?1", slug).then(([x]) => x))),
  ]);
  return all.map((w, k) => {
    const { won, n: votes } = duels[k];
    const facts: Fact[] = [];
    const say = (label: string, n: number, of: number) => { if (of >= CROWD_MIN) facts.push({ label, pct: pct(n, of) }); };
    /** How often this happened to them in a game, whatever the set. No slot means anything at all. */
    const n = (game: string, slot?: number) => tallies.reduce((sum, t) => sum + (t.game === game && (slot === undefined || t.slot === slot) && w.sets.some((s) => s.id === t.set_id && s.at === t.item) ? t.n : 0), 0);
    say("Wins one on one", won, votes);
    say("Smash", n("smash", 0), n("smash"));
    say("Underrated", n("rated", 0), n("rated"));
    const placed = n("mini");
    say("S tier", n("mini", 0), placed);
    for (const s of w.sets) {
      const of = (item: number) => tallies.find((t) => t.game === "mix" && t.set_id === s.id && t.item === item)?.n ?? 0;
      say(`Number one in ${s.title}`, of(s.at), of(-1));
    }
    return { facts, votes, tiers: placed >= CROWD_MIN ? TIERS.map((_, slot) => pct(n("mini", slot), placed)) : null };
  });
}

/** Where everyone in a set stands, going by their votes against each other. */
async function ranking({ id, title }: { id: string; title: string }): Promise<Ranking> {
  const pics = ourSet(id)!.pics.map((p) => WHO.get(slugOf(p.name))!);
  const rows = await q(`with ids as (select value from json_each(?1)), met as (select a, b, a_wins, n from duels where a in ids and b in ids)
    select who, sum(w) as w, sum(n) as n from (select a as who, a_wins as w, n from met union all select b, n - a_wins, n from met) group by who having sum(n) >= ?2 order by 1.0 * sum(w) / sum(n) desc, sum(n) desc`,
    JSON.stringify(pics.map((w) => w.slug)), CROWD_MIN);
  return { id, title, of: pics.length, rows: rows.map((r) => ({ ...face(WHO.get(r.who)!), pct: pct(r.w, r.n) })) };
}

const days = (rows: any[]): Day[] => rows.map((r) => ({ day: r.day, pct: pct(r.w, r.n), n: r.n }));
/** One or two days don't make a line. */
const LINE = 3;

const faces = (who: Who) => rivals(who).map(face);
export type Duel = {
  sides: [Face, Face]; votes: Votes; facts: { label: string; pct: [number, number] }[]; sets: { id: string; title: string }[];
  /** Who each of them could face next. */ next: [Face[], Face[]];
  about: [About, About]; post: Post | null; /** What's known about both. */ same: { label: string; both: [string, string] }[]; sums: string[]; asked: { q: string; a: string }[];
  /** How many percent were for the first one, day by day. */ days: Day[];
  /** How both did against the same people. */ common: { face: Face; pct: [number, number] }[];
  /** The numbers are made up, to show what the page will look like. */ demo?: boolean;
};
export async function duel([a, b]: [Who, Who], user: User | null, demo = false): Promise<Duel> {
  const all = async () => {
    const [votes, [one, two], line, met] = await Promise.all([
      votesOf(a.slug, b.slug, user), told([a, b]),
      q("select day, a_wins as w, n from duel_days where a = ? and b = ? and day > ? and n > 0 order by day", a.slug, b.slug, today() - DAYS),
      q("select a, b, a_wins, n from duels where (a in (?1, ?2) or b in (?1, ?2)) and n >= ?3 order by n desc limit 80", a.slug, b.slug, CROWD_MIN),
    ]);
    const against = (who: string) => new Map(met.filter((r) => r.a === who || r.b === who).map((r) => [r.a === who ? r.b : r.a, pct(r.a === who ? r.a_wins : r.n - r.a_wins, r.n)] as [string, number]));
    const [x, y] = [against(a.slug), against(b.slug)];
    return {
      votes, days: line.length >= LINE ? days(line) : [],
      // Only what's known about both can be compared.
      facts: one.facts.flatMap((f) => { const other = two.facts.find((z) => z.label === f.label); return other ? [{ label: f.label, pct: [f.pct, other.pct] as [number, number] }] : []; }),
      common: [...x].flatMap(([slug, n]) => { const w = WHO.get(slug), m = y.get(slug); return w && m !== undefined ? [{ face: face(w), pct: [n, m] as [number, number] }] : []; }).slice(0, 6),
    };
  };
  const numbers = demo ? sample.duel(a, b) : await all();
  const now = Date.now();
  return {
    sides: [a, b].map((w) => ({ ...w.pic, slug: w.slug })) as [Face, Face], ...numbers, ...(demo && { demo }),
    sets: a.sets.filter((s) => b.sets.some((x) => x.id === s.id)).map(({ id, title }) => ({ id, title })),
    next: [faces(a), faces(b)], about: [about(a, now), about(b, now)], post: DUELS[`${a.slug}-vs-${b.slug}`] ?? null, ...sideBySide(a, b, now),
  };
}

export type Person = {
  who: Face; facts: Fact[]; votes: number; duels: { face: Face; /** In percent, once enough people voted. */ won: number | null }[]; sets: string[];
  about: About; asked: { q: string; a: string }[]; ranks: Ranking[]; tiers: number[] | null; days: Day[]; demo?: boolean;
};
export async function person(who: Who, demo = false): Promise<Person> {
  const all = async () => {
    const [[told1], rows, line, ranks] = await Promise.all([
      told([who]), q("select a, b, a_wins, n from duels where (a = ?1 or b = ?1) and n >= ?2 order by n desc limit 24", who.slug, CROWD_MIN),
      q("select day, sum(case when a = ?1 then a_wins else n - a_wins end) as w, sum(n) as n from duel_days where (a = ?1 or b = ?1) and day > ?2 group by day having sum(n) > 0 order by day", who.slug, today() - DAYS),
      Promise.all(who.sets.map(ranking)),
    ]);
    return {
      ...told1, days: line.length >= LINE ? days(line) : [],
      // Three people aren't a ranking of twenty.
      ranks: ranks.filter((r) => r.rows.length * 2 >= r.of && r.rows.some((x) => x.slug === who.slug)),
      duels: rows.flatMap((r) => { const other = WHO.get(r.a === who.slug ? r.b : r.a); return other ? [{ face: face(other), won: pct(r.a === who.slug ? r.a_wins : r.n - r.a_wins, r.n) }] : []; }),
    };
  };
  const { duels: known, ...numbers } = demo ? sample.person(who) : await all();
  const fresh = rivals(who, 24).filter((w) => !known.some((x) => x.face.slug === w.slug)).map((w) => ({ face: face(w), won: null }));
  const now = Date.now();
  return { who: { ...who.pic, slug: who.slug }, ...numbers, ...(demo && { demo }), duels: [...known, ...fresh].slice(0, 24), sets: who.sets.map((s) => s.id), about: about(who, now), asked: questions(who, now) };
}

/** Every page worth finding: those enough people voted on. */
export async function found(): Promise<string[]> {
  const [duels, people] = await Promise.all([
    q("select a, b from duels where n >= ? order by n desc limit 20000", ENOUGH),
    q("select who, sum(n) as n from (select a as who, n from duels union all select b, n from duels) group by who having sum(n) >= ?", ENOUGH),
  ]);
  return [...people.filter((x) => WHO.has(x.who)).map((x) => `/who/${x.who}`), ...duels.filter((x) => pair(x.a, x.b)).map((x) => `/vs/${x.a}-vs-${x.b}`)];
}

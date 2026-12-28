import { type Face, type Who, WHO, face, rivals, together } from "../lib/people.ts";
import { q, batch } from "./db.ts";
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
  await batch(
    ["insert into duels (a, b) values (?, ?) on conflict do nothing", a, b],
    [`update duels set a_wins = a_wins + ?4 - coalesce((select won from duel_votes where user_id = ?1 and a = ?2 and b = ?3), 0),
      n = n + not exists (select 1 from duel_votes where user_id = ?1 and a = ?2 and b = ?3) where a = ?2 and b = ?3`, user.id, a, b, won],
    ["insert into duel_votes (user_id, a, b, won) values (?, ?, ?, ?) on conflict do update set won = excluded.won", user.id, a, b, won],
  );
  return votesOf(a, b, user);
}

/** Something people said about somebody, in percent. The same thing has the same label for everyone. */
export type Fact = { label: string; pct: number };
type Told = { facts: Fact[]; votes: number };

/** What came out of all the games these were in. */
async function told(all: Who[]): Promise<Told[]> {
  const [tallies, duels] = await Promise.all([
    q("select set_id, game, item, slot, n from tallies where set_id in (select value from json_each(?)) and game in ('mix', 'smash', 'rated', 'mini')", JSON.stringify([...new Set(all.flatMap((w) => w.sets.map((s) => s.id)))])),
    Promise.all(all.map(({ slug }) => q("select coalesce(sum(case when a = ?1 then a_wins else n - a_wins end), 0) as won, coalesce(sum(n), 0) as n from duels where a = ?1 or b = ?1", slug).then(([x]) => x))),
  ]);
  return all.map((w, k) => {
    const { won, n: votes } = duels[k];
    const facts: Fact[] = [];
    const say = (label: string, n: number, of: number) => { if (of >= CROWD_MIN) facts.push({ label, pct: Math.round((100 * n) / of) }); };
    /** How often this happened to them in a game, whatever the set. No slot means anything at all. */
    const n = (game: string, slot?: number) => tallies.reduce((sum, t) => sum + (t.game === game && (slot === undefined || t.slot === slot) && w.sets.some((s) => s.id === t.set_id && s.at === t.item) ? t.n : 0), 0);
    say("Wins one on one", won, votes);
    say("Smash", n("smash", 0), n("smash"));
    say("Underrated", n("rated", 0), n("rated"));
    say("S tier", n("mini", 0), n("mini"));
    for (const s of w.sets) {
      const of = (item: number) => tallies.find((t) => t.game === "mix" && t.set_id === s.id && t.item === item)?.n ?? 0;
      say(`Number one in ${s.title}`, of(s.at), of(-1));
    }
    return { facts, votes };
  });
}

const faces = (who: Who) => rivals(who).map(face);
export type Duel = { sides: [Face, Face]; votes: Votes; facts: { label: string; pct: [number, number] }[]; sets: { id: string; title: string }[]; /** Who each of them could face next. */ next: [Face[], Face[]] };
export async function duel([a, b]: [Who, Who], user: User | null): Promise<Duel> {
  const [votes, [one, two]] = await Promise.all([votesOf(a.slug, b.slug, user), told([a, b])]);
  return {
    sides: [a, b].map((w) => ({ ...w.pic, slug: w.slug })) as [Face, Face], votes,
    // Only what's known about both can be compared.
    facts: one.facts.flatMap((f) => { const other = two.facts.find((x) => x.label === f.label); return other ? [{ label: f.label, pct: [f.pct, other.pct] as [number, number] }] : []; }),
    sets: a.sets.filter((s) => b.sets.some((x) => x.id === s.id)).map(({ id, title }) => ({ id, title })),
    next: [faces(a), faces(b)],
  };
}

export type Person = { who: Face; facts: Fact[]; votes: number; duels: { face: Face; /** In percent, once enough people voted. */ won: number | null }[]; sets: string[] };
export async function person(who: Who): Promise<Person> {
  const [[about], rows] = await Promise.all([told([who]), q("select a, b, a_wins, n from duels where (a = ?1 or b = ?1) and n >= ?2 order by n desc limit 24", who.slug, CROWD_MIN)]);
  const known = rows.flatMap((r) => {
    const other = WHO.get(r.a === who.slug ? r.b : r.a);
    return other ? [{ face: face(other), won: Math.round((100 * (r.a === who.slug ? r.a_wins : r.n - r.a_wins)) / r.n) }] : [];
  });
  const fresh = rivals(who, 24).filter((w) => !known.some((x) => x.face.slug === w.slug)).map((w) => ({ face: face(w), won: null }));
  return { who: { ...who.pic, slug: who.slug }, ...about, duels: [...known, ...fresh].slice(0, 24), sets: who.sets.map((s) => s.id) };
}

/** Every page worth finding: those enough people voted on. */
export async function found(): Promise<string[]> {
  const [duels, people] = await Promise.all([
    q("select a, b from duels where n >= ? order by n desc limit 20000", ENOUGH),
    q("select who, sum(n) as n from (select a as who, n from duels union all select b, n from duels) group by who having sum(n) >= ?", ENOUGH),
  ]);
  return [...people.filter((x) => WHO.has(x.who)).map((x) => `/who/${x.who}`), ...duels.filter((x) => pair(x.a, x.b)).map((x) => `/vs/${x.a}-vs-${x.b}`)];
}

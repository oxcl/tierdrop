import { type GameId, type Question, type Round, evidence, fit, maxRounds, next, rank, rng, tiers } from "../lib/engine.ts";
import type { GroupResult, Item, Verdict } from "../lib/types.ts";
import { q } from "./db.ts";
import { grid } from "./store.ts";

/** How a party thinks: which card comes next, who agrees with whom, and what the group ends up with. The live part is in room.ts. */

/** Fewer than playing alone, because every card brings in several opinions. */
const CARDS = 10;
export const FACES = ["🦊", "🐸", "🐼", "🦄", "🐙", "🐯", "🐧", "🦁", "🐨", "🐷", "🐰", "🐵"];

export type Answers = Record<string, number[]>;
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
export function consensus(cards: Card[], answers: Answers[], n: number): Round[] {
  const out: Round[] = [];
  cards.forEach((c, k) => {
    const all = Object.values(answers[k] ?? {});
    if (all.length) out.push({ ...c, a: typical(c, all, fit(n, out).mean) });
  });
  return out;
}

export const cardsFor = (n: number) => Math.min(CARDS, maxRounds(n));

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
export function naming(rows: { id: string; name: string }[]): Map<string, string> {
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
     from group_results g join lists l on l.id = g.list_id join users u on u.id = l.user_id where g.id = ? and l.hidden = 0`,
    id,
  );
  if (!r) return null;
  const d: Stored = JSON.parse(r.data);
  const items: Item[] = JSON.parse(r.items);
  // Only ids are stored, so people who delete their account disappear from here too.
  const found = await q<{ id: string; name: string }>("select id, name from users where id in (select value from json_each(?))", JSON.stringify(d.players.map((p) => p.id)));
  const names = naming(d.players.flatMap((p) => found.find((x) => x.id === p.id) ?? []));
  const all = [...names.values()];
  return {
    id: r.id, name: all.length > 3 ? `${all[0]}, ${all[1]} & ${all.length - 2} more` : all.length > 1 ? `${all.slice(0, -1).join(", ")} & ${all[all.length - 1]}` : (all[0] ?? "Guest"),
    list: { id: r.list_id, title: r.title, items, players: r.players, author: r.author, authorId: r.author_id },
    order: d.order, tiers: d.tiers, agree: null, hotTake: null, vs: null,
    badge: { title: "", line: "" }, grid: grid(r.title, items, d.order, d.tiers),
    players: d.players.filter((p) => names.has(p.id)).map((p) => ({ name: names.get(p.id)!, face: FACES[p.face], sync: p.sync })),
    awards: awards(d, names),
  };
}

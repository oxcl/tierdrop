/** Made-up numbers for ?demo, to see what a page looks like once people have voted. The page says so, and search engines don't get to see it. */
import { slugOf } from "../lib/names.ts";
import { ourSet } from "../lib/ours.ts";
import { type Who, WHO, face, rivals } from "../lib/people.ts";
import type { Day } from "./duels.ts";

/** The same number between 0 and 1 for the same word, every time. */
const luck = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 1540483477); return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32; };
const good = (w: Who) => 0.25 + 0.5 * luck(w.slug);
/** In percent, how often the first one wins. */
const wins = (a: Who, b: Who) => { const [x, y] = a.slug < b.slug ? [a, b] : [b, a]; const p = Math.round(100 * (0.5 + 0.7 * (good(x) - good(y)) + 0.1 * (luck(x.slug + y.slug) - 0.5))); return x === a ? p : 100 - p; };
const between = (n: number) => Math.max(3, Math.min(97, Math.round(n)));
const line = (key: string, end: number): Day[] => {
  const today = Math.floor(Date.now() / 86_400_000);
  const was = 14 * (luck(`${key}was`) - 0.5);
  return Array.from({ length: 30 }, (_, k) => ({ day: today - 29 + k, pct: between(end - was * (1 - k / 29) + 5 * (luck(`${key}${k}`) - 0.5)), n: Math.round(40 + k * 6 + 90 * luck(`${k}${key}`)) }));
};
const about = (w: Who) => [
  { label: "Smash", pct: between(100 * good(w) + 18) }, { label: "Underrated", pct: between(75 - 50 * luck(`${w.slug}u`)) },
  { label: "S tier", pct: between(60 * good(w)) }, { label: "Number one", pct: between(26 * good(w)) },
];
const average = (w: Who, all: Who[]) => Math.round(all.reduce((sum, x) => sum + wins(w, x), 0) / all.length);

export const sample = {
  duel(a: Who, b: Who) {
    const n = 800 + Math.round(9000 * luck(a.slug + b.slug)), won = Math.round((n * wins(a, b)) / 100);
    const other = about(b);
    return {
      votes: { a: won, b: n - won, mine: null }, days: line(a.slug + b.slug, wins(a, b)),
      facts: about(a).map((f, k) => ({ label: f.label, pct: [f.pct, other[k].pct] as [number, number] })),
      common: rivals(a).filter((w) => w !== b && rivals(b, 30).includes(w)).slice(0, 6).map((w) => ({ face: face(w), pct: [wins(a, w), wins(b, w)] as [number, number] })),
    };
  },
  person(who: Who) {
    const all = rivals(who, 24), pct = average(who, all);
    const raw = [good(who) * 2, 1.1, 1, 0.9 - good(who) * 0.8, 0.7 - good(who) * 0.7].map((x, k) => Math.max(0.1, x) * (0.8 + 0.4 * luck(`${who.slug}t${k}`))), sum = raw.reduce((x, y) => x + y);
    const tiers = raw.map((x) => Math.round((100 * x) / sum));
    return {
      votes: 4000 + Math.round(30000 * luck(`${who.slug}n`)), tiers, days: line(who.slug, pct),
      facts: [{ label: "Wins one on one", pct }, ...about(who).map((f) => (f.label === "S tier" ? { ...f, pct: tiers[0] } : f))],
      duels: all.map((w) => ({ face: face(w), won: wins(who, w) })),
      ranks: who.sets.map(({ id, title }) => {
        const pics = ourSet(id)!.pics.map((p) => WHO.get(slugOf(p.name))!);
        return { id, title, of: pics.length, rows: pics.map((w) => ({ ...face(w), pct: average(w, pics.filter((x) => x !== w)) })).sort((x, y) => y.pct - x.pct) };
      }),
    };
  },
};

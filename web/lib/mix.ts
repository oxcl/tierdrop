import { GAMES, type GameId, type Outcome, alike, crowns, gameOf } from "./games.ts";

/** One game of a mix: who was dealt, and how it ended. */
export type Round = { game: GameId; deal: number[]; outcome: Outcome };
export const MOST_ROUNDS = 6;

/** How many a game gets: a handful of taps, so a mix never drags on. A game that's all there is gets a little more. */
const SIZE: Record<GameId, [round: number, alone: number]> = {
  knockout: [4, 8], king: [5, 10], fmk: [3, 9], smash: [5, 12], save: [12, 20], likely: [12, 20], last: [6, 9], wheel: [9, 9], rated: [4, 10], team: [10, 15], rank: [4, 8], mini: [5, 8],
};
export function sizeOf(game: GameId, n: number, alone: boolean): number {
  const most = Math.min(n, SIZE[game][alone ? 1 : 0]);
  const by = { fmk: 3, team: 5, save: 4, likely: 4 }[game as string] ?? 1;
  return game === "knockout" ? 2 ** Math.floor(Math.log2(most)) : most - (most % by);
}

export const shuffle = <T,>(list: T[]) => {
  const a = [...list];
  for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; }
  return a;
};

/** Games that work with this many photos, in a random order that ends with a winner. */
export function surprise(n: number): GameId[] {
  const can = shuffle(GAMES.filter((g) => g.min <= n).map((g) => g.id));
  const last = can.find(crowns)!;
  return [...can.filter((g) => g !== last).slice(0, 4), last];
}
/** A mix as it should be: known games that work with this many photos, each once. */
export const cleanMix = (mix: unknown, n: number): GameId[] =>
  [...new Set(Array.isArray(mix) ? mix : [])].filter((g): g is GameId => typeof g === "string" && (gameOf(g)?.min ?? Infinity) <= n).slice(0, MOST_ROUNDS);

/** How much a round says someone was liked, from 0 to 1. */
function worth({ game, deal, outcome }: Round, k: number): number {
  const v = outcome.find(([x]) => x === k)?.[1];
  const { marks, means } = gameOf(game)!;
  // Luck and silly questions say nothing about it.
  if (v === undefined) return game === "likely" || game === "wheel" ? 0.5 : 0.25;
  if (marks) return marks[v].worth;
  if (game === "last") return v === 1 ? 0.9 : 0.1;
  return means === "tier" ? 1 - v / 4 : means === "price" ? 0.8 : means === "place" ? 1 - (v - 1) / deal.length : outcome[0][0] === k ? 1 : Math.min(0.9, 0.4 + v / deal.length);
}
/** The same over all the rounds someone was in. */
export function liking(rounds: Round[]): Map<number, number> {
  const all = new Map<number, number[]>();
  for (const r of rounds) for (const k of r.deal) all.set(k, [...(all.get(k) ?? []), worth(r, k)]);
  return new Map([...all].map(([k, w]) => [k, w.reduce((a, b) => a + b) / w.length]));
}

/** Who plays the next round. New faces first, but the last round is between the favourites so far. */
export function nextDeal(game: GameId, n: number, before: Round[], mix: number): number[] {
  const liked = liking(before);
  const everyone = shuffle(Array.from({ length: n }, (_, k) => k));
  const last = before.length === mix - 1;
  const score = (k: number) => liked.get(k) ?? (last ? 0.5 : 2);
  return shuffle(everyone.sort((a, b) => score(b) - score(a)).slice(0, sizeOf(game, n, mix === 1)));
}

/** Who came out on top: the winner of the last round. If several did well in it, whoever was liked best overall. */
export function best(rounds: Round[]): number {
  const last = rounds[rounds.length - 1];
  if (crowns(last.game)) return last.outcome[0][0];
  const liked = liking(rounds);
  const score = (k: number) => worth(last, k) * 10 + liked.get(k)!;
  return last.outcome.map(([k]) => k).reduce((a, b) => (score(b) > score(a) ? b : a));
}

/** How alike two people were over the same rounds, 0 to 100. */
export function together(a: Round[], b: Round[]): number {
  const n = Math.min(a.length, b.length);
  return Math.round(a.slice(0, n).reduce((sum, r, k) => sum + (r.game === b[k].game ? alike(r.game, r.outcome, b[k].outcome) : 0), 0) / n);
}

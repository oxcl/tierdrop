import { GAMES, type GameId, type Outcome, alike, crowns, gameOf } from "./games.ts";

/** One game of a mix: who was dealt, and how it ended. */
export type Round = { game: GameId; deal: number[]; outcome: Outcome };
export const MOST_ROUNDS = 6;

/** How many a game gets. Rounds are short, so a mix doesn't drag on. A game that's all there is gets more. */
const SIZE: Record<GameId, [round: number, alone: number]> = { knockout: [8, 16], king: [8, 20], fmk: [6, 15], team: [15, 20], last: [9, 9], rank: [5, 10], mini: [8, 8] };
export function sizeOf(game: GameId, n: number, alone: boolean): number {
  const most = Math.min(n, SIZE[game][alone ? 1 : 0]);
  return game === "knockout" ? 2 ** Math.floor(Math.log2(most)) : game === "fmk" ? most - (most % 3) : game === "team" ? most - (most % 5) : most;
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
  return [...can.filter((g) => g !== last).slice(0, 3), last];
}
/** A mix as it should be: known games that work with this many photos, each once. */
export const cleanMix = (mix: unknown, n: number): GameId[] =>
  [...new Set(Array.isArray(mix) ? mix : [])].filter((g): g is GameId => typeof g === "string" && (gameOf(g)?.min ?? Infinity) <= n).slice(0, MOST_ROUNDS);

/** How much someone was liked, from 0 to 1, over all the rounds they were in. */
export function liking(rounds: Round[]): Map<number, number> {
  const all = new Map<number, number[]>();
  for (const { game, deal, outcome } of rounds) {
    const how = new Map(outcome);
    deal.forEach((k) => {
      const v = how.get(k);
      const worth = v === undefined ? 0.25 : { place: 1 - (v - 1) / deal.length, streak: outcome[0][0] === k ? 1 : Math.min(0.9, 0.4 + v / deal.length), fate: [0.9, 1, 0][v], tier: 1 - v / 4, price: 0.8 }[gameOf(game)!.means]!;
      all.set(k, [...(all.get(k) ?? []), worth]);
    });
  }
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

/** Who came out on top: the winner of the last round. If that round has none, whoever was liked best overall. */
export function best(rounds: Round[]): number {
  const last = rounds[rounds.length - 1];
  if (crowns(last.game)) return last.outcome[0][0];
  const liked = liking(rounds);
  return last.outcome.map(([k]) => k).reduce((a, b) => (liked.get(b)! > liked.get(a)! ? b : a));
}

/** How alike two people were over the same rounds, 0 to 100. */
export function together(a: Round[], b: Round[]): number {
  const n = Math.min(a.length, b.length);
  return Math.round(a.slice(0, n).reduce((sum, r, k) => sum + (r.game === b[k].game ? alike(r.game, r.outcome, b[k].outcome) : 0), 0) / n);
}

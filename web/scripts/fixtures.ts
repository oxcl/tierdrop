// Writes shared/engine-fixtures.json, which the web and Android engines must both reproduce.
import { writeFileSync } from "node:fs";
import { GAMES, type GameId, type Question, type Round, fit, match, next, rank, rng, tiers } from "../lib/engine.ts";
import { answer } from "./sim-player.ts";

const cases = [4, 5, 6, 8, 12, 16, 25, 40].flatMap((n) =>
  ([GAMES, ["duel"], ["tug", "slot", "tier"], ["king", "blitz", "blind", "best"]] as GameId[][]).map((games, g) => {
    const seed = n * 100 + g - 2_000_000_000 * (g % 2);
    const pick = rng(seed);
    const reply = rng(seed + 1);
    const taste = Array.from({ length: n }, () => reply() * 5 - 2.5);
    const rounds: Round[] = [];
    const questions: Question[] = [];
    for (let q; (q = next(n, games, rounds, pick)); ) {
      questions.push(q);
      rounds.push(answer(q, taste, reply));
    }
    const { mean } = fit(n, rounds);
    const order = rank(n, rounds);
    return { n, games, seed, rounds, questions, mean, order, tiers: tiers(order, mean), match: match(order, mean.map((_, k) => k)) };
  }),
);
writeFileSync(new URL("../../shared/engine-fixtures.json", import.meta.url), JSON.stringify(cases));
console.log(`${cases.length} cases`);

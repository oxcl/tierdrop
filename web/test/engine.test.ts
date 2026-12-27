import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GAMES, type Round, fit, match, maxRounds, next, rank, rng, tiers, validRound } from "../lib/engine";
import { answer } from "../scripts/sim-player";

const cases = JSON.parse(readFileSync(new URL("../../shared/engine-fixtures.json", import.meta.url), "utf8"));

describe("engine", () => {
  it("reproduces the shared fixtures", () => {
    for (const c of cases) {
      const rand = rng(c.seed);
      c.questions.forEach((q: any, k: number) => expect(next(c.n, c.games, c.rounds.slice(0, k), rand)).toEqual(q));
      expect(next(c.n, c.games, c.rounds, rand)).toBeNull();
      const f = fit(c.n, c.rounds);
      f.mean.forEach((m, k) => expect(m).toBeCloseTo(c.mean[k], 8));
      expect(rank(c.n, c.rounds, f)).toEqual(c.order);
      expect(tiers(c.order, f.mean)).toEqual(c.tiers);
    }
  });
  it("only asks valid questions and ends with one final", () => {
    for (const c of cases) {
      expect(c.rounds.every((r: Round) => validRound(c.n, r))).toBe(true);
      expect(c.rounds.filter((r: Round) => r.g === "final")).toHaveLength(1);
      expect(c.rounds.length).toBeLessThanOrEqual(maxRounds(c.n) + 1);
      expect(c.rounds.every((r: Round) => r.g === "final" || r.g === "duel" || c.games.includes(r.g))).toBe(true);
    }
  });
  it("always crowns the winner of the final", () => {
    for (const c of cases) {
      const f = c.rounds.at(-1);
      expect(c.order.indexOf(f.i[f.a[0]])).toBeLessThan(c.order.indexOf(f.i[1 - f.a[0]]));
    }
  });
  it("tiers never go back up and S is never empty", () => {
    for (const c of cases) {
      expect(c.tiers[0]).toBe(0);
      for (let k = 1; k < c.n; k++) expect(c.tiers[k]).toBeGreaterThanOrEqual(c.tiers[k - 1]);
    }
  });
  it("a harder pull means a bigger gap", () => {
    const gap = (v: number) => { const { mean } = fit(2, [{ g: "tug", i: [0, 1], a: [v] }]); return mean[1] - mean[0]; };
    expect(gap(0)).toBeCloseTo(0);
    expect(gap(90)).toBeGreaterThan(gap(30));
    expect(gap(-50)).toBeLessThan(0);
  });
  it("beats random duels of the same length", () => {
    let smart = 0, random = 0;
    for (let s = 0; s < 40; s++) {
      const rand = rng(s + 1);
      const taste = Array.from({ length: 16 }, () => rand() * 5 - 2.5);
      const truth = taste.map((_, k) => k).sort((x, y) => taste[y] - taste[x]);
      const rounds: Round[] = [];
      for (let q; (q = next(16, GAMES, rounds, rand)); ) rounds.push(answer(q, taste, rand));
      smart += match(rank(16, rounds), truth);
      random += match(rank(16, rounds.map(() => { const x = Math.floor(rand() * 16); return answer({ g: "duel", i: [x, (x + 1 + Math.floor(rand() * 15)) % 16] }, taste, rand); })), truth);
    }
    expect(smart / 40).toBeGreaterThan(random / 40 + 4);
  });
  it("rejects malformed answers", () => {
    for (const r of [null, {}, { g: "duel", i: [0, 0], a: [0] }, { g: "duel", i: [0, 9], a: [0] }, { g: "duel", i: [0, 1], a: [2] }, { g: "tug", i: [0, 1], a: [101] }, { g: "blind", i: [0, 1, 2, 3, 4], a: [0, 0, 1, 2, 3] }, { g: "best", i: [0, 1, 2, 3], a: [1, 1] }, { g: "nope", i: [], a: [] }])
      expect(validRound(5, r)).toBe(false);
  });
});

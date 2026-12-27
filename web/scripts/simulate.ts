// How good are the rankings? node --experimental-strip-types scripts/simulate.ts
import { GAMES, type GameId, type Round, next, rank, rng, match } from "../lib/engine.ts";
import { answer } from "./sim-player.ts";

const mixes: [string, readonly GameId[]][] = [["all games", GAMES], ["duel only", ["duel"]], ["best only", ["best"]], ["tug only", ["tug"]], ["duel+best+slot", ["duel", "best", "slot"]]];
console.log("n   mix              cards  match%  winner=true#1  winner in top3  | random duels, same card count");
for (const n of [8, 16, 32])
  for (const [name, games] of mixes) {
    let cards = 0, m = 0, w1 = 0, w3 = 0, rm = 0, r1 = 0;
    const N = 300;
    for (let s = 0; s < N; s++) {
      const rand = rng(s * 7919 + n);
      const taste = Array.from({ length: n }, () => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand()) * 1.5);
      const truth = taste.map((_, k) => k).sort((x, y) => taste[y] - taste[x]);
      const rounds: Round[] = [];
      for (let q; (q = next(n, games, rounds, rand)); ) rounds.push(answer(q, taste, rand));
      const got = rank(n, rounds);
      cards += rounds.length; m += match(got, truth);
      w1 += +(got[0] === truth[0]); w3 += +(truth.indexOf(got[0]) < 3);
      const rr: Round[] = rounds.map(() => {
        const x = Math.floor(rand() * n); const y = (x + 1 + Math.floor(rand() * (n - 1))) % n;
        return answer({ g: "duel", i: [x, y] }, taste, rand);
      });
      const base = rank(n, rr); rm += match(base, truth); r1 += +(base[0] === truth[0]);
    }
    const p = (x: number) => ((100 * x) / N).toFixed(0).padStart(3) + "%";
    console.log(String(n).padEnd(3), name.padEnd(16), (cards / N).toFixed(1).padStart(5), (m / N).toFixed(1).padStart(7), p(w1).padStart(11), p(w3).padStart(15), "      |", (rm / N).toFixed(1), p(r1));
  }

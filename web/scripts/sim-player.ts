import { type Question, type Round } from "../lib/engine.ts";

/** A pretend player with a hidden true taste who answers with realistic noise. */
export function answer(q: Question, taste: number[], rand: () => number): Round {
  const g = () => -Math.log(-Math.log(Math.min(1 - 1e-12, Math.max(1e-12, rand()))));
  const u = q.i.map((k) => taste[k] + g() * 0.7);
  const { i } = q;
  switch (q.g) {
    case "duel":
    case "final":
      return { ...q, a: [u[0] >= u[1] ? 0 : 1] };
    case "tug":
      return { ...q, a: [Math.round(100 * Math.tanh((u[1] - u[0]) / 2.5))] };
    case "best":
      return { ...q, a: [u.indexOf(Math.max(...u)), u.indexOf(Math.min(...u))] };
    case "slot": {
      const gap = i.slice(1).filter((_, k) => u[k + 1] > u[0]).length;
      return { ...q, a: [gap] };
    }
    case "tier":
      return { ...q, a: [Math.min(4, Math.max(0, Math.round(2 - (u[0] - 0.4) / 0.9)))] };
    case "king": {
      let c = 0;
      return { ...q, a: [1, 2, 3].map((k) => (u[k] > u[c] ? ((c = k), 1) : 0)) };
    }
    case "blitz":
      return { ...q, a: [u[0] >= u[1] ? 0 : 1, Math.round(Math.max(400, 2600 - 900 * Math.abs(u[0] - u[1])))] };
    case "blind":
      return { ...q, a: u.map((x) => u.filter((y) => y > x).length) };
  }
}

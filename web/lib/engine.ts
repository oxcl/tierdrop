/**
 * Tierdrop ranking engine.
 *
 * Every mini-game is reduced to weighted pairwise evidence and fitted with one Bayesian
 * Bradley-Terry model (Gaussian prior, MAP by Newton's method, Laplace covariance).
 * The next question is the one with the highest expected information gain.
 *
 * android/.../engine/Engine.kt is a line-by-line port. shared/engine-fixtures.json holds both to
 * the same answers, so change them together and re-run `npm run fixtures`.
 */

export const GAMES = ["duel", "tug", "best", "slot", "tier", "king", "blitz", "blind"] as const;
export type GameId = (typeof GAMES)[number];
export type RoundGame = GameId | "final";

/**
 * One answered card. `i` = item indexes shown, `a` = the answer:
 *  duel, final  i=[x,y]            a=[0|1]            which one won
 *  tug          i=[x,y]            a=[-100..100]      negative pulls towards x
 *  best         i=[4 items]        a=[best,worst]     positions in i
 *  slot         i=[x,l1,l2,l3]     a=[0..3]           gap x was dropped in, 0 = on top
 *  tier         i=[x]              a=[0..4]           S..D
 *  king         i=[champ,c1,c2,c3] a=[0|1 x3]         1 = the challenger took the crown
 *  blitz        i=[x,y]            a=[0|1|-1, ms]     -1 = ran out of time
 *  blind        i=[5, as revealed] a=[slot per item]  0 = best
 */
export type Round = { g: RoundGame; i: number[]; a: number[] };
export type Question = { g: RoundGame; i: number[] };

export const TIERS = ["S", "A", "B", "C", "D"] as const;
export const MIN_ITEMS = 4;
export const MAX_ITEMS = 40;
export const BLITZ_MS = 3000;

const PRIOR_VAR = 2.25;
const TIER_CENTRE = [2, 1, 0, -1, -2];
/** Single ratings are less reliable than choices, so a tier drop only nudges. */
const TIER_WEIGHT = 0.8;
const TIER_SHARE = [0.15, 0.25, 0.3, 0.2, 0.1];

type Pair = { x: number; y: number; p: number; w: number };
type Pull = { x: number; t: number; w: number };

export function evidence(rounds: Round[]): { pairs: Pair[]; pulls: Pull[] } {
  const pairs: Pair[] = [];
  const pulls: Pull[] = [];
  const beat = (x: number, y: number, w: number, p = 1) => pairs.push({ x, y, p, w });
  for (const { g, i, a } of rounds) {
    switch (g) {
      case "duel":
        beat(i[a[0]], i[1 - a[0]], 1);
        break;
      case "final":
        beat(i[a[0]], i[1 - a[0]], 1.5);
        break;
      case "tug":
        beat(i[0], i[1], 1.3, 0.5 - (0.47 * a[0]) / 100);
        break;
      case "best": {
        const [b, w] = a;
        for (let k = 0; k < i.length; k++) if (k !== b) beat(i[b], i[k], k === w ? 1 : 0.8);
        for (let k = 0; k < i.length; k++) if (k !== b && k !== w) beat(i[k], i[w], 0.8);
        break;
      }
      case "slot":
        for (let k = 1; k < i.length; k++) {
          if (a[0] < k) beat(i[0], i[k], 0.9);
          else beat(i[k], i[0], 0.9);
        }
        break;
      case "tier":
        pulls.push({ x: i[0], t: TIER_CENTRE[a[0]], w: TIER_WEIGHT });
        break;
      case "king": {
        let champ = i[0];
        for (let k = 1; k < i.length; k++) {
          if (a[k - 1] === 1) {
            beat(i[k], champ, 1);
            champ = i[k];
          } else beat(champ, i[k], 1);
        }
        break;
      }
      case "blitz": {
        if (a[0] < 0) beat(i[0], i[1], 0.5, 0.5);
        else {
          // A quick tap means a clear favourite, a slow one means it was close.
          const slow = Math.min(1, Math.max(0, (a[1] - 700) / (BLITZ_MS - 700)));
          beat(i[a[0]], i[1 - a[0]], 0.8, 0.97 - 0.25 * slow);
        }
        break;
      }
      case "blind":
        for (let x = 0; x < i.length; x++)
          for (let y = 0; y < i.length; y++)
            if (a[x] < a[y]) beat(i[x], i[y], a[y] - a[x] === 1 ? 0.4 : 0.7);
        break;
    }
  }
  return { pairs, pulls };
}

export type Fit = { mean: number[]; cov: number[][] };

const sigmoid = (d: number) => 1 / (1 + Math.exp(-d));

export function fit(n: number, rounds: Round[]): Fit {
  const { pairs, pulls } = evidence(rounds);
  const mean = new Array<number>(n).fill(0);
  let cov: number[][] = [];
  for (let iter = 0; iter < 30; iter++) {
    const grad = mean.map((m) => -m / PRIOR_VAR);
    const h = mean.map((_, r) => mean.map((_, c) => (r === c ? 1 / PRIOR_VAR : 0)));
    for (const { x, y, p, w } of pairs) {
      const s = sigmoid(mean[x] - mean[y]);
      grad[x] += w * (p - s);
      grad[y] -= w * (p - s);
      const k = w * s * (1 - s);
      h[x][x] += k;
      h[y][y] += k;
      h[x][y] -= k;
      h[y][x] -= k;
    }
    for (const { x, t, w } of pulls) {
      grad[x] += w * (t - mean[x]);
      h[x][x] += w;
    }
    cov = invert(h);
    let biggest = 0;
    for (let r = 0; r < n; r++) {
      let step = 0;
      for (let c = 0; c < n; c++) step += cov[r][c] * grad[c];
      step = Math.max(-2, Math.min(2, step));
      mean[r] += step;
      biggest = Math.max(biggest, Math.abs(step));
    }
    if (biggest < 1e-9) break;
  }
  return { mean, cov };
}

/** Gauss-Jordan. The matrix is symmetric positive definite, so no pivoting is needed. */
function invert(m: number[][]): number[][] {
  const n = m.length;
  const a = m.map((r) => r.slice());
  const inv = m.map((_, r) => m.map((_, c) => (r === c ? 1 : 0)));
  for (let k = 0; k < n; k++) {
    const d = a[k][k];
    for (let c = 0; c < n; c++) {
      a[k][c] /= d;
      inv[k][c] /= d;
    }
    for (let r = 0; r < n; r++) {
      if (r === k) continue;
      const f = a[r][k];
      if (f === 0) continue;
      for (let c = 0; c < n; c++) {
        a[r][c] -= f * a[k][c];
        inv[r][c] -= f * inv[k][c];
      }
    }
  }
  return inv;
}

/** Item indexes, best first. Whoever wins the final is always ranked above the other finalist. */
export function rank(n: number, rounds: Round[], f: Fit = fit(n, rounds)): number[] {
  // Rounded, so that equal scores tie on every platform instead of being split by float noise.
  const score = f.mean.map((m) => Math.floor(m * 1e7 + 0.5));
  const order = score.map((_, k) => k).sort((x, y) => score[y] - score[x] || x - y);
  const last = rounds.find((r) => r.g === "final");
  if (last) {
    const win = order.indexOf(last.i[last.a[0]]);
    const lose = order.indexOf(last.i[1 - last.a[0]]);
    if (win > lose) [order[win], order[lose]] = [order[lose], order[win]];
  }
  return order;
}

/**
 * Cuts the ranking into S..D where the biggest gaps are, while leaning towards a natural tier
 * list shape. Returns the tier index of each position in `order`.
 */
export function tiers(order: number[], mean: number[]): number[] {
  const n = order.length;
  const v = order.map((k) => mean[k]).sort((x, y) => y - x);
  const avg = v.reduce((s, x) => s + x, 0) / n;
  const sd = Math.sqrt(v.reduce((s, x) => s + (x - avg) ** 2, 0) / n) || 1;
  const z = v.map((x) => (x - avg) / sd);
  const T = TIERS.length;
  const cost = Array.from({ length: T + 1 }, () => new Array<number>(n + 1).fill(Infinity));
  const from = Array.from({ length: T + 1 }, () => new Array<number>(n + 1).fill(0));
  cost[0][0] = 0;
  for (let t = 1; t <= T; t++)
    for (let end = 0; end <= n; end++)
      for (let start = 0; start <= end; start++) {
        const size = end - start;
        if (t === 1 && size === 0) continue;
        if (cost[t - 1][start] === Infinity) continue;
        let sum = 0;
        for (let k = start; k < end; k++) sum += z[k];
        let ss = 0;
        for (let k = start; k < end; k++) ss += (z[k] - sum / size) ** 2;
        const off = size - TIER_SHARE[t - 1] * n;
        const c = cost[t - 1][start] + ss + (0.8 * off * off) / n;
        if (c < cost[t][end] - 1e-9) {
          cost[t][end] = c;
          from[t][end] = start;
        }
      }
  const out = new Array<number>(n).fill(0);
  let end = n;
  for (let t = T; t >= 1; t--) {
    for (let k = from[t][end]; k < end; k++) out[k] = t - 1;
    end = from[t][end];
  }
  return out;
}

/** mulberry32: tiny and identical in Kotlin. */
export function rng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PLAY: Record<GameId, { weight: number; early: number; min: number; max: number }> = {
  duel: { weight: 3, early: 0.7, min: 2, max: 99 },
  tug: { weight: 2, early: 0.7, min: 2, max: 99 },
  best: { weight: 3, early: 2, min: 4, max: 99 },
  slot: { weight: 2, early: 0, min: 4, max: 99 },
  tier: { weight: 1.2, early: 1.5, min: 2, max: 3 },
  king: { weight: 1.5, early: 0, min: 4, max: 2 },
  blitz: { weight: 1.5, early: 0.7, min: 2, max: 99 },
  blind: { weight: 1.5, early: 1.5, min: 5, max: 1 },
};

/** Cards in a session, without the final. Long enough to rank well, short enough to finish. */
export function maxRounds(n: number): number {
  return Math.min(24, Math.max(7, Math.round(4 + n * 0.75)));
}

/** Comparisons after which more cards barely move the ranking. */
export function targetPairs(n: number): number {
  return Math.round(n * Math.log2(n) * 0.9);
}

export function progress(n: number, rounds: Round[]): number {
  if (rounds.some((r) => r.g === "final")) return 1;
  const { pairs, pulls } = evidence(rounds);
  const done = Math.max(rounds.length / maxRounds(n), (pairs.length + pulls.length) / targetPairs(n));
  return Math.min(1, done) * 0.95;
}

/** The next card, or null once the final has been played. */
export function next(n: number, games: readonly GameId[], rounds: Round[], rand: () => number): Question | null {
  if (rounds.some((r) => r.g === "final")) return null;
  const f = fit(n, rounds);
  if (progress(n, rounds) >= 0.95) return { g: "final", i: shuffle(rank(n, rounds, f).slice(0, 2), rand) };

  const seen = new Array<number>(n).fill(0);
  const met = new Map<number, number>();
  for (const r of rounds) for (const k of r.i) seen[k]++;
  for (const { x, y } of evidence(rounds).pairs) {
    const key = Math.min(x, y) * n + Math.max(x, y);
    met.set(key, (met.get(key) ?? 0) + 1);
  }
  const covered = seen.filter((s) => s > 0).length / n;
  const last = rounds.length ? rounds[rounds.length - 1] : null;
  const g = pickGame(n, games, rounds, covered, rand);

  const order = rank(n, rounds, f);
  const place = new Array<number>(n).fill(0);
  order.forEach((k, pos) => (place[k] = pos));
  const fresh = (k: number) => (last && last.i.includes(k) ? 0.6 : 1);

  // Expected information gain of asking x vs y, favouring the top of the list (that is what
  // people care about), unseen pairs, and items that were not on the previous card.
  const gain: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let x = 0; x < n; x++)
    for (let y = x + 1; y < n; y++) {
      const p = sigmoid(f.mean[x] - f.mean[y]);
      const v = f.cov[x][x] + f.cov[y][y] - 2 * f.cov[x][y];
      const top = covered < 1 ? 0 : 1 - (place[x] + place[y]) / (2 * (n - 1));
      const again = Math.pow(0.5, met.get(x * n + y) ?? 0);
      const s = 0.5 * Math.log(1 + p * (1 - p) * v) * (1 + 0.8 * top) * again * fresh(x) * fresh(y);
      gain[x][y] = gain[y][x] = s * (0.85 + 0.3 * rand());
    }

  if (g === "tier" || g === "slot") {
    let x = 0;
    let bestScore = -1;
    for (let k = 0; k < n; k++) {
      const s = f.cov[k][k] * fresh(k) * (0.9 + 0.2 * rand());
      if (s > bestScore) {
        bestScore = s;
        x = k;
      }
    }
    if (g === "tier") return { g, i: [x] };
    // Three rungs spread around where x probably belongs, best first.
    const rungs = order.filter((k) => k !== x);
    const step = Math.max(1, Math.floor(rungs.length / 4));
    const mid = Math.min(rungs.length - 1 - step, Math.max(step, place[x]));
    return { g, i: [x, rungs[mid - step], rungs[mid], rungs[mid + step]] };
  }
  if (g === "king") {
    const champ = order[0];
    const rest = order.filter((k) => k !== champ).sort((x, y) => gain[champ][y] - gain[champ][x] || x - y);
    return { g, i: [champ, ...rest.slice(0, 3)] };
  }

  const size = g === "best" ? 4 : g === "blind" ? 5 : 2;
  let a = 0;
  let b = 1;
  for (let x = 0; x < n; x++) for (let y = x + 1; y < n; y++) if (gain[x][y] > gain[a][b]) [a, b] = [x, y];
  const group = [a, b];
  while (group.length < size) {
    let add = -1;
    let most = -1;
    for (let k = 0; k < n; k++) {
      if (group.includes(k)) continue;
      let s = 0;
      for (const m of group) s += gain[k][m];
      if (s > most) {
        most = s;
        add = k;
      }
    }
    group.push(add);
  }
  return { g, i: shuffle(group, rand) };
}

function pickGame(n: number, games: readonly GameId[], rounds: Round[], covered: number, rand: () => number): GameId {
  const last = rounds.length ? rounds[rounds.length - 1].g : null;
  const weigh = (g: GameId) => {
    const { weight, early, min, max } = PLAY[g];
    if (!games.includes(g) || n < min || rounds.filter((r) => r.g === g).length >= max) return 0;
    return weight * (covered < 0.6 ? early : 1);
  };
  let w = GAMES.map((g) => (g === last ? 0 : weigh(g)));
  if (w.every((x) => x === 0)) w = GAMES.map(weigh);
  let r = rand() * w.reduce((s, x) => s + x, 0);
  for (let k = 0; k < GAMES.length; k++) {
    if (w[k] === 0) continue;
    r -= w[k];
    if (r < 0) return GAMES[k];
  }
  return "duel";
}

function shuffle(list: number[], rand: () => number): number[] {
  const out = list.slice();
  for (let k = out.length - 1; k > 0; k--) {
    const j = Math.floor(rand() * (k + 1));
    [out[k], out[j]] = [out[j], out[k]];
  }
  return out;
}

/** How alike two rankings are, 0..100 (50 = no relation). Kendall's tau, rescaled. */
export function match(a: number[], b: number[]): number {
  const pos = new Map(b.map((k, p) => [k, p]));
  let same = 0;
  let all = 0;
  for (let x = 0; x < a.length; x++)
    for (let y = x + 1; y < a.length; y++) {
      all++;
      if (pos.get(a[x])! < pos.get(a[y])!) same++;
    }
  return all ? Math.round((100 * same) / all) : 100;
}

/** Whether an answer from the outside world is well formed. */
export function validRound(n: number, r: unknown): r is Round {
  if (typeof r !== "object" || r === null) return false;
  const { g, i, a } = r as Round;
  if (!Array.isArray(i) || !Array.isArray(a)) return false;
  if (!i.every((k) => Number.isInteger(k) && k >= 0 && k < n) || new Set(i).size !== i.length) return false;
  if (!a.every((k) => Number.isInteger(k))) return false;
  const is = (il: number, al: number, lo: number, hi: number) =>
    i.length === il && a.length === al && a.every((k) => k >= lo && k <= hi);
  switch (g) {
    case "duel":
    case "final":
      return is(2, 1, 0, 1);
    case "tug":
      return is(2, 1, -100, 100);
    case "best":
      return is(4, 2, 0, 3) && a[0] !== a[1];
    case "slot":
      return is(4, 1, 0, 3);
    case "tier":
      return is(1, 1, 0, 4);
    case "king":
      return is(4, 3, 0, 1);
    case "blitz":
      return i.length === 2 && a.length === 2 && a[0] >= -1 && a[0] <= 1 && a[1] >= 0 && a[1] <= 60000;
    case "blind":
      return is(5, 5, 0, 4) && new Set(a).size === 5;
    default:
      return false;
  }
}

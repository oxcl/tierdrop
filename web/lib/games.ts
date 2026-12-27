export type GameId = "knockout" | "fmk" | "team" | "last" | "rank" | "mini" | "king";
/** How a game went, as [which one, what happened to it]: a place, a tier, a price or a streak. See GAMES for which. */
export type Outcome = [number, number][];

export const FATE = [{ label: "Fuck", color: "#ff3d7f" }, { label: "Marry", color: "#ffc53d" }, { label: "Kill", color: "#5b6078" }];
export const TIERS = [["S", "#ff5a5f"], ["A", "#ff9a3d"], ["B", "#ffc53d"], ["C", "#2bcb92"], ["D", "#4a9bff"]] as const;

export const GAMES: { id: GameId; name: string; line: string; min: number; /** The second number of an outcome. */ means: "place" | "fate" | "price" | "tier" | "streak" }[] = [
  { id: "knockout", name: "Knockout", line: "Two in, one stays. Down to a winner.", min: 4, means: "place" },
  { id: "fmk", name: "Fuck, Marry, Kill", line: "Three at a time. No skipping.", min: 3, means: "fate" },
  { id: "team", name: "$15 team", line: "Fifteen dollars. Big names, or a crowd?", min: 10, means: "price" },
  { id: "last", name: "Last one standing", line: "Send them home, one at a time.", min: 5, means: "place" },
  { id: "rank", name: "Rank them", line: "Best to worst. Move them as often as you like.", min: 5, means: "place" },
  { id: "mini", name: "Mini tier list", line: "S to D. Defend your choices.", min: 5, means: "tier" },
  { id: "king", name: "King of the hill", line: "The winner stays. How long can they last?", min: 4, means: "streak" },
];
export const gameOf = (id: string) => GAMES.find((g) => g.id === id);
/** These end with one winner, who comes first in the outcome. */
export const crowns = (game: GameId) => ["place", "streak"].includes(gameOf(game)!.means);

/** What the crowd is counted by: only the winner, or everyone and where they ended up. */
export const counted = (game: GameId, o: Outcome): Outcome => (crowns(game) ? [[o[0][0], 0]] : game === "team" ? o.map(([k]) => [k, 0]) : o);

/** Nobody can send in something a game couldn't have ended with. `n` is how many are in the set. */
export function fits(game: GameId, n: number, deal: unknown, o: unknown): boolean {
  const index = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < n;
  if (!Array.isArray(deal) || !deal.length || !deal.every(index) || new Set(deal).size < deal.length) return false;
  if (!Array.isArray(o) || !o.length || o.length > 30 || !o.every((x) => Array.isArray(x) && x.length === 2 && deal.includes(x[0]) && Number.isInteger(x[1]))) return false;
  const [who, what] = [o.map((x) => x[0] as number), o.map((x) => x[1] as number)];
  if (game !== "king" && new Set(who).size < who.length) return false;
  const top = { place: 10, fate: 2, price: 5, tier: 4, streak: n }[gameOf(game)!.means];
  if (what.some((x) => x < (["fate", "tier"].includes(gameOf(game)!.means) ? 0 : 1) || x > top)) return false;
  if (game === "fmk") return o.length % 3 === 0 && what.every((x, k) => x === k % 3);
  if (game === "team") return what.reduce((a, b) => a + b) <= 15;
  return true;
}

/** How alike two people's outcomes of the same deal are, 0 to 100. For games with a winner only that counts: 0 or 100. */
export function alike(game: GameId, a: Outcome, b: Outcome): number {
  if (game === "knockout" || game === "king") return a[0][0] === b[0][0] ? 100 : 0;
  const theirs = new Map(b);
  if (game === "team") return Math.round((200 * a.filter(([k]) => theirs.has(k)).length) / (a.length + b.length));
  const both = a.filter(([k]) => theirs.has(k));
  if (!both.length) return 0;
  if (game === "fmk") return Math.round((100 * both.filter(([k, v]) => theirs.get(k) === v).length) / both.length);
  // Of every two, how often they're the same way round. Being in the same tier for one and not the other counts half.
  let [same, all] = [0, 0];
  for (let x = 0; x < both.length; x++)
    for (let y = x + 1; y < both.length; y++) {
      const [mine, other] = [Math.sign(both[x][1] - both[y][1]), Math.sign(theirs.get(both[x][0])! - theirs.get(both[y][0])!)];
      same += 1 - Math.abs(mine - other) / 2;
      all++;
    }
  return all ? Math.round((100 * same) / all) : 100;
}

/** A finished mix, ready to show to anyone. The deals are in it, so a friend can play the very same rounds. */
export type Shared = {
  id: string; name: string; userId: string; set: import("./types.ts").PhotoSet;
  /** `crowd`: for each part of the outcome, how many percent of people had it the same way. Null while too few have played. */
  rounds: (import("./mix.ts").Round & { crowd: (number | null)[] })[];
  /** Who came out on top, and how many percent of people ended up with the same one. */
  best: number; share: number | null;
};

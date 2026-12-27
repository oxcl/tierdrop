export type GameId = "knockout" | "fmk" | "smash" | "save" | "likely" | "last" | "wheel" | "rated" | "team" | "rank" | "mini" | "king";
/** How a game went, as [which one, what happened to it]: a place, a tier, a price, a streak or one of the game's own marks. See GAMES for which. */
export type Outcome = [number, number][];

/** Something that can happen to someone. `worth` is how much that says they're liked, from 0 to 1. */
export type Mark = { label: string; color: string; worth: number };
const [PINK, GOLD, GREY, GREEN, ORANGE, PURPLE] = ["#ff3d7f", "#ffc53d", "#5b6078", "#1f9d55", "#ff9a3d", "#7c4dff"];
export const FATE: Mark[] = [{ label: "Fuck", color: PINK, worth: 0.9 }, { label: "Marry", color: GOLD, worth: 1 }, { label: "Kill", color: GREY, worth: 0 }];
export const TIERS = [["S", "#ff5a5f"], ["A", "#ff9a3d"], ["B", "#ffc53d"], ["C", "#2bcb92"], ["D", "#4a9bff"]] as const;
/** For "Who would…?". Results remember which one by its place, so only ever add at the end. */
export const ASKS: [ask: string, label: string][] = [
  ["survive a zombie apocalypse", "Survivor"], ["get you into trouble", "Trouble"], ["win in a fight", "Fighter"], ["steal your fries", "Fry thief"], ["secretly run the world", "Boss"],
  ["cry at the end of a film", "Softie"], ["be living a double life", "Spy"], ["make the best villain", "Villain"], ["be your best friend", "Bestie"], ["ghost you", "Ghost"],
];
/** Which question comes first. It follows from who's in it, so two friends who are dealt the same get the same questions. */
export const askFrom = (pics: { src: string }[]) => [...pics.map((p) => p.src).sort().join("")].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 9973, 0) % ASKS.length;
export const WHEEL = ["Soulmate", "Roommate", "Nemesis"];

export const GAMES: { id: GameId; name: string; line: string; min: number; /** The second number of an outcome. */ means: "place" | "mark" | "price" | "tier" | "streak"; marks?: Mark[] }[] = [
  { id: "knockout", name: "Knockout", line: "Two in, one stays. Down to a winner.", min: 4, means: "place" },
  { id: "fmk", name: "Fuck, Marry, Kill", line: "Three people. No skipping.", min: 3, means: "mark", marks: FATE },
  { id: "smash", name: "Smash or pass", line: "Swipe right, or don't.", min: 4, means: "mark", marks: [{ label: "Smash", color: PINK, worth: 0.95 }, { label: "Pass", color: GREY, worth: 0.1 }] },
  { id: "save", name: "Save one", line: "Four of them. Three seconds.", min: 4, means: "mark", marks: [{ label: "Saved", color: GREEN, worth: 0.95 }] },
  { id: "likely", name: "Who would…?", line: "Trust your gut.", min: 4, means: "mark", marks: ASKS.map(([, label]) => ({ label, color: PURPLE, worth: 0.5 })) },
  { id: "last", name: "Who leaves?", line: "Half of them have to go.", min: 4, means: "place" },
  { id: "wheel", name: "Stop the wheel", line: "Luck picks your soulmate.", min: 4, means: "mark", marks: WHEEL.map((label, k) => ({ label, color: [PINK, PURPLE, GREY][k], worth: 0.5 })) },
  { id: "rated", name: "Overrated?", line: "Or underrated? Say it.", min: 4, means: "mark", marks: [{ label: "Underrated", color: GREEN, worth: 0.8 }, { label: "Overrated", color: ORANGE, worth: 0.2 }] },
  { id: "team", name: "$15 team", line: "Fifteen dollars. Big names, or a crowd?", min: 10, means: "price" },
  { id: "rank", name: "Rank them", line: "Best to worst. Move them as often as you like.", min: 4, means: "place" },
  { id: "mini", name: "Mini tier list", line: "S to D. Defend your choices.", min: 5, means: "tier" },
  { id: "king", name: "King of the hill", line: "The winner stays. How long can they last?", min: 4, means: "streak" },
];
export const gameOf = (id: string) => GAMES.find((g) => g.id === id);
/** These end with one winner, who comes first in the outcome. */
export const crowns = (game: GameId) => ["knockout", "rank", "king"].includes(game);

/** What to write on someone, `at` being where they are in the outcome. */
export function markOf(game: GameId, v: number, at: number): { label: string; color?: string } {
  const g = gameOf(game)!;
  if (g.marks) return g.marks[v];
  // Old results have places here. The first one stayed then, too.
  if (game === "last") return v === 1 ? { label: "Stays", color: GREEN } : { label: "Out", color: GREY };
  if (g.means === "tier") return { label: TIERS[v][0], color: TIERS[v][1] };
  if (g.means === "price") return { label: `$${v}`, color: GREEN };
  return { label: g.means === "streak" ? `${v} in a row` : game === "knockout" && at > 1 ? "3–4" : `${v}` };
}
/** How many photos next to each other when showing an outcome. */
export const across = (game: GameId, n: number) => (game === "rated" ? 2 : ["fmk", "last", "likely", "wheel", "save"].includes(game) ? 3 : n > 5 ? Math.min(5, Math.ceil(n / 2)) : n);

/** In these, everyone who was dealt ends up somewhere, so it's known who had the choice. */
export const everyone = (game: GameId) => ["fmk", "mini", "smash", "rated", "last"].includes(game);
/** What the crowd is counted by: only the winner, or everyone and where they ended up. Not when it's about who they happened to be up against. */
export const counted = (game: GameId, o: Outcome): Outcome => (crowns(game) ? [[o[0][0], 0]] : game === "team" ? o.map(([k]) => [k, 0]) : everyone(game) ? o : []);

/** Nobody can send in something a game couldn't have ended with. `n` is how many are in the set. */
export function fits(game: GameId, n: number, deal: unknown, o: unknown): boolean {
  const index = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < n;
  if (!Array.isArray(deal) || !deal.length || !deal.every(index) || new Set(deal).size < deal.length) return false;
  if (!Array.isArray(o) || !o.length || o.length > 30 || !o.every((x) => Array.isArray(x) && x.length === 2 && deal.includes(x[0]) && Number.isInteger(x[1]))) return false;
  const [who, what] = [o.map((x) => x[0] as number), o.map((x) => x[1] as number)];
  if (game !== "king" && new Set(who).size < who.length) return false;
  const g = gameOf(game)!;
  const top = { place: 10, mark: (g.marks?.length ?? 0) - 1, price: 5, tier: 4, streak: n }[g.means];
  if (what.some((x) => x < (["mark", "tier"].includes(g.means) ? 0 : 1) || x > top)) return false;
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
  if (gameOf(game)!.marks || game === "last") return Math.round((100 * both.filter(([k, v]) => theirs.get(k) === v).length) / a.length);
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

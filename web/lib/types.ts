import type { GameId, RoundGame } from "./engine.ts";

export type Item = { name: string; emoji: string | null; image: string | null };
export type ListCard = { id: string; title: string; items: Item[]; count: number; players: number; author: string };
export type List = ListCard & {
  authorId: string;
  games: GameId[];
  /** Everyone's ranking, best first. Null until enough people have played. */
  crowd: number[] | null;
  /** [a, b, times a was picked over b, times they met], with a < b. */
  votes: [number, number, number, number][];
};
export type Result = {
  id: string;
  name: string;
  userId: string;
  list: Pick<List, "id" | "title" | "items" | "players" | "author" | "authorId">;
  order: number[];
  tiers: number[];
  /** Share of pairs this player and everyone else put the same way round. */
  agree: number | null;
  hotTake: { item: number; mine: number; crowd: number } | null;
  badge: { title: string; line: string };
  /** The friend this run was played against, and the item the two disagree on most. */
  vs: { id: string; name: string; match: number; winner: number; order: number[]; clash: { item: number; mine: number; theirs: number } | null } | null;
  /** The tier list as emoji, for pasting into a chat. */
  grid: string;
};
/** How one card went, once everyone has answered. */
export type Verdict = {
  mood: "happy" | "wow" | "smug" | "cry";
  text: string;
  /** Who chose what, most popular first. `tier` colours a tier row, `item` shows a sticker. */
  picks: { label: string; item: number | null; tier: number | null; who: string[] }[];
};
export type PartyPlayer = { id: string; name: string; face: string; here: boolean; done: boolean };
export type Party = {
  /** Changes when a new round starts in the same room. */
  round: number;
  code: string;
  phase: "lobby" | "play" | "show" | "end";
  /** Card number, from 0. */
  n: number;
  progress: number;
  /** Milliseconds left, and how many there were. */
  left: number;
  time: number;
  hostId: string;
  /** This viewer's id if they're in the party. */
  you: string | null;
  list: Pick<List, "id" | "title" | "items" | "players" | "author" | "authorId">;
  players: PartyPlayer[];
  question: { g: RoundGame; i: number[] } | null;
  verdict: Verdict | null;
  result: GroupResult | null;
  /** This viewer's own result, once the party is over. */
  playId: string | null;
};
export type GroupResult = Omit<Result, "userId" | "vs"> & {
  vs: null;
  players: { name: string; face: string; sync: number | null }[];
  awards: { icon: string; title: string; line: string }[];
};
export type Daily = {
  list: ListCard;
  /** When the next one starts, ISO 8601. */
  endsAt: string;
  playersToday: number;
  /** Days in a row this person has played, counting today or up to yesterday. */
  streak: number;
  /** Their result, once they've played today's. */
  played: string | null;
};

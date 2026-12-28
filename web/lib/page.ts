import type { Shared } from "./games.ts";
import type { Duel, Person } from "../worker/duels.ts";
import type { Face } from "./people.ts";
import type { PhotoSet, SetCard } from "./types.ts";

/** What each kind of page needs to show itself. */
export type View =
  | { kind: "home"; cards: SetCard[]; duels: [Face, Face][] }
  /** Two of ours against each other, and everyone votes. */
  | ({ kind: "duel" } & Omit<Duel, "sets"> & { sets: SetCard[] })
  | ({ kind: "person" } & Omit<Person, "sets"> & { sets: SetCard[] })
  /** Without a set it's the one made in this browser. */
  | { kind: "set"; set: PhotoSet | null; more: SetCard[]; /** Straight into the first round. */ play?: boolean; vs?: Shared }
  /** Videos to post, made out of a set. */
  | { kind: "video"; set: PhotoSet | null }
  | { kind: "result"; result: Shared }
  | { kind: "tug"; code: string }
  | { kind: "create" } | { kind: "me" } | { kind: "privacy" } | { kind: "terms" } | { kind: "gone" };

export type Page = {
  view: View;
  /** Where this page really lives, when that isn't what was asked for. */
  path: string;
  title: string;
  site: { origin: string; contact: string; ads: { client: string; slot: string; /** Full-screen ones after a game, too. */ full: boolean } | null };
};

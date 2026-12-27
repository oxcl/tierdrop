import type { Daily, GroupResult, List, ListCard, Party, Result } from "./types.ts";

/** What each kind of page needs to show itself. */
export type View =
  | { kind: "home"; q: string; sort: string; page: number; lists: ListCard[]; more: boolean; daily: Daily | null; name?: string }
  | { kind: "list"; list: List; isNew: boolean; name?: string }
  | { kind: "play"; list: List; vs?: string }
  | { kind: "result"; result: Result; mine: boolean; fresh: boolean }
  | { kind: "group"; result: GroupResult; name?: string }
  | { kind: "party"; party: Party; name: string }
  | { kind: "create" } | { kind: "games" } | { kind: "me" } | { kind: "privacy" } | { kind: "terms" } | { kind: "gone" } | { kind: "noparty" };

export type Page = {
  view: View;
  /** Where this page really lives, when that isn't what was asked for. */
  path: string;
  title: string;
  site: { origin: string; host: string; contact: string; ads: { client: string; slot: string } | null };
};

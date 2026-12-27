import { Link } from "@/lib/router";
import type { SetCard } from "@/lib/types";
import { Photo } from "./photo";

export const times = (n: number) => (n === 1 ? "1 play" : `${n < 1000 ? n : `${(n / 1000).toFixed(n < 10_000 ? 1 : 0).replace(".0", "")}k`} plays`);
/** What's true and worth saying about a set in a few words. */
export const about = (s: SetCard) => (s.plays ? times(s.plays) : s.author && s.author !== "Guest" ? `by ${s.author}` : `${s.count} to pick from`);

/** A set on a shelf: two of its faces against each other, and what it's called. */
export const Card = ({ set: s, rank, turn = 0 }: { set: SetCard; rank?: number; /** Which pair of faces, so a set doesn't look the same on every shelf. */ turn?: number }) => (
  <Link className="h-card" href={`/set/${s.id}`}>
    <span className="h-pair">{[0, 1].map((k) => <Photo key={k} pic={{ ...s.faces[(turn * 2 + k) % s.faces.length], name: "" }} later />)}{rank && <em>{rank}</em>}</span>
    <strong>{s.title}</strong><small>{about(s)}</small>
  </Link>
);

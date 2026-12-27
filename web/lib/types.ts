import type { GameId } from "./games.ts";
import photos from "./photos.json";

/** wide: shown whole, with black around it, because cropping it hides what it is.
 * tiny: a blurred preview that comes with the page, for the moment before the photo is there. */
export type Shot = { src: string; at?: string; tiny?: string; wide?: boolean };
/** `more` are other photos of the same one, to swipe through. */
export type Pic = Shot & { name: string; more?: Shot[] };
/** Whoever wins most often in a set, and in how many percent of the games. */
export type Top = Pic & { share: number };
/** `mix` is what it's played with, in order. Whoever made the set chose that. */
export type PhotoSet = { id: string; title: string; mix: GameId[]; author: string | null; authorId: string | null; plays: number; pics: Pic[]; top?: Top };
/** Enough of a set to show it on the front page. `heat` is how often it was played lately, `faces` are the first few in it. */
export type SetCard = Omit<PhotoSet, "pics"> & { heat: number; created: number; cover: Shot; faces: Pic[]; count: number };

type Credit = { page: string; by: string; licence: string };
type Credited = Pic & Credit & { more?: (Shot & Credit)[] };
const everyone = new Map((photos as { pics: Credited[] }[]).flatMap((s) => s.pics.map((p) => [p.name, p])));
const shelf = (id: string) => (photos as { id: string; pics: Credited[] }[]).find((s) => s.id === id)?.pics ?? [];
const named = (...names: string[]) => names.map((n) => everyone.get(n)!);

/** The sets that come with the site, in the order they're shown until enough people have played. Results count by position, so only ever add at the end of one. */
const ours: { id: string; title: string; created: string; mix: GameId[]; pics: Credited[] }[] = [
  { id: "women", title: "Ideal type: women", created: "2026-12-26", mix: ["smash", "save", "likely", "last", "knockout"], pics: shelf("women") },
  { id: "kpop", title: "K-pop queens", created: "2026-12-27", mix: ["save", "smash", "wheel", "likely", "king"], pics: [...named("Jennie", "Lisa", "Jisoo"), ...shelf("kpop")] },
  { id: "actresses", title: "Hollywood's leading ladies", created: "2026-12-27", mix: ["rated", "smash", "save", "mini", "knockout"], pics: named("Ana de Armas", "Sydney Sweeney", "Margot Robbie", "Jenna Ortega", "Scarlett Johansson", "Zendaya", "Gal Gadot", "Megan Fox", "Emma Watson", "Natalie Portman", "Monica Bellucci", "Anya Taylor-Joy", "Deepika Padukone") },
  { id: "men", title: "Ideal type: men", created: "2026-12-26", mix: ["smash", "likely", "last", "wheel", "knockout"], pics: shelf("men") },
  { id: "pop", title: "Pop stars", created: "2026-12-27", mix: ["rated", "likely", "smash", "save", "king"], pics: [...named("Dua Lipa", "Taylor Swift", "Billie Eilish", "Rihanna", "Jennie", "Harry Styles", "Lisa", "Zendaya", "Jisoo"), ...shelf("pop")] },
  { id: "crush", title: "Celebrity crush", created: "2026-12-27", mix: ["wheel", "smash", "likely", "last", "king"], pics: named("Zendaya", "Timothée Chalamet", "Margot Robbie", "Henry Cavill", "Jennie", "Pedro Pascal", "Sydney Sweeney", "Jacob Elordi", "Dua Lipa", "Michael B. Jordan", "Ana de Armas", "Harry Styles", "Jenna Ortega", "Ryan Gosling", "Taylor Swift", "Idris Elba", "Megan Fox", "Chris Hemsworth", "Lisa", "Keanu Reeves") },
  { id: "heroes", title: "Hottest superhero", created: "2026-12-27", mix: ["likely", "smash", "save", "team", "knockout"], pics: named("Gal Gadot", "Henry Cavill", "Scarlett Johansson", "Chris Hemsworth", "Margot Robbie", "Jason Momoa", "Zendaya", "Robert Pattinson", "Natalie Portman", "Michael B. Jordan", "Idris Elba", "Pedro Pascal") },
  { id: "cars", title: "Dream cars", created: "2026-12-26", mix: ["rated", "save", "team", "last", "king"], pics: shelf("cars") },
  { id: "football", title: "Football's greatest", created: "2026-12-27", mix: ["rated", "likely", "team", "save", "rank"], pics: shelf("football") },
  { id: "food", title: "One food for life", created: "2026-12-27", mix: ["save", "rated", "last", "mini", "knockout"], pics: shelf("food") },
  { id: "dogs", title: "Best dog", created: "2026-12-26", mix: ["likely", "last", "wheel", "save", "knockout"], pics: shelf("dogs") },
  { id: "cats", title: "Best cat", created: "2026-12-27", mix: ["save", "likely", "mini", "king"], pics: shelf("cats") },
  { id: "cute", title: "Cutest animal", created: "2026-12-27", mix: ["save", "likely", "wheel", "last", "knockout"], pics: shelf("cute") },
  { id: "wild", title: "Coolest animal", created: "2026-12-27", mix: ["likely", "mini", "save", "rated", "king"], pics: shelf("wild") },
  { id: "places", title: "Dream trip", created: "2026-12-27", mix: ["save", "rated", "last", "rank"], pics: shelf("places") },
];
// The ones whose photos aren't there yet stay out.
export const OURS = ours.filter((s) => s.pics.length >= 10);
export const ourSet = (id: string): PhotoSet | null => {
  const s = OURS.find((x) => x.id === id);
  return s ? { id: s.id, title: s.title, mix: s.mix, author: null, authorId: null, plays: 0, pics: s.pics } : null;
};
export const toCard = ({ pics, ...rest }: PhotoSet, created: number): SetCard => {
  const { src, at, tiny, wide } = pics[0];
  // Only what's on screen first needs its preview.
  return { ...rest, heat: 0, created, cover: { src, at, tiny, wide }, faces: pics.slice(0, 6).map((p, k) => ({ name: p.name, src: p.src, at: p.at, wide: p.wide, tiny: k < 2 ? p.tiny : undefined })), count: pics.length };
};

/** The sets that come with the site. Only the Worker loads this: it knows every photo and who took it. */
import type { GameId } from "./games.ts";
import photos from "./photos.json";
import { type Credit, type PhotoSet, type Pic, type SetCard, type Shot, toCard } from "./types.ts";

type Credited = Pic & Credit & { more?: (Shot & Credit)[] };
const everyone = new Map((photos as { pics: Credited[] }[]).flatMap((s) => s.pics.map((p) => [p.name, p])));
const shelf = (id: string) => (photos as { id: string; pics: Credited[] }[]).find((s) => s.id === id)?.pics ?? [];
/** The same photo under another name, like the part somebody plays. */
const role = (name: string, who: string): Credited => ({ ...everyone.get(who)!, name, more: undefined });
const named = (...names: string[]) => names.map((n) => everyone.get(n)!);

/** The sets that come with the site, in the order they're shown until enough people have played. Results count by position, so only ever add at the end of one. */
const ours: { id: string; title: string; created: string; mix: GameId[]; pics: Credited[] }[] = [
  { id: "women", title: "Ideal type: women", created: "2026-12-26", mix: ["smash", "save", "likely", "last", "knockout"], pics: shelf("women") },
  { id: "streamers", title: "Streamers and YouTubers", created: "2026-12-28", mix: ["rated", "likely", "save", "team", "king"], pics: shelf("streamers") },
  { id: "kpop", title: "K-pop queens", created: "2026-12-28", mix: ["save", "smash", "wheel", "likely", "king"], pics: [...named("Jennie", "Lisa", "Jisoo"), ...shelf("kpop")] },
  { id: "tv", title: "TV characters", created: "2026-12-28", mix: ["likely", "team", "save", "rated", "knockout"], pics: [role("Wednesday", "Jenna Ortega"), ...shelf("tv"), role("Tommy Shelby", "Cillian Murphy"), role("Geralt", "Henry Cavill"), role("Joel", "Pedro Pascal"), role("Rue", "Zendaya")] },
  { id: "men", title: "Ideal type: men", created: "2026-12-26", mix: ["smash", "likely", "last", "wheel", "knockout"], pics: shelf("men") },
  { id: "football", title: "Football's greatest", created: "2026-12-27", mix: ["rated", "likely", "team", "save", "rank"], pics: shelf("football") },
  { id: "pop", title: "Pop stars", created: "2026-12-27", mix: ["rated", "likely", "smash", "save", "king"], pics: [...named("Dua Lipa", "Taylor Swift", "Billie Eilish", "Rihanna", "Jennie", "Harry Styles", "Lisa", "Zendaya", "Jisoo"), ...shelf("pop")] },
  { id: "models", title: "Supermodels", created: "2026-12-28", mix: ["smash", "save", "wheel", "mini", "knockout"], pics: shelf("models") },
  { id: "crush", title: "Celebrity crush", created: "2026-12-27", mix: ["wheel", "smash", "likely", "last", "king"], pics: named("Zendaya", "Timothée Chalamet", "Margot Robbie", "Henry Cavill", "Jennie", "Pedro Pascal", "Sydney Sweeney", "Jacob Elordi", "Dua Lipa", "Michael B. Jordan", "Ana de Armas", "Harry Styles", "Jenna Ortega", "Ryan Gosling", "Taylor Swift", "Idris Elba", "Megan Fox", "Chris Hemsworth", "Lisa", "Keanu Reeves") },
  { id: "kpopmen", title: "K-pop kings", created: "2026-12-28", mix: ["smash", "save", "likely", "wheel", "knockout"], pics: shelf("kpopmen") },
  { id: "cars", title: "Dream cars", created: "2026-12-26", mix: ["rated", "save", "team", "last", "king"], pics: shelf("cars") },
  { id: "rap", title: "Best rapper", created: "2026-12-28", mix: ["rated", "save", "team", "likely", "king"], pics: shelf("rap") },
  { id: "actresses", title: "Hollywood's leading ladies", created: "2026-12-27", mix: ["rated", "smash", "save", "mini", "knockout"], pics: named("Ana de Armas", "Sydney Sweeney", "Margot Robbie", "Jenna Ortega", "Scarlett Johansson", "Zendaya", "Gal Gadot", "Megan Fox", "Emma Watson", "Natalie Portman", "Monica Bellucci", "Anya Taylor-Joy", "Deepika Padukone") },
  { id: "food", title: "One food for life", created: "2026-12-27", mix: ["save", "rated", "last", "mini", "knockout"], pics: shelf("food") },
  { id: "f1", title: "Formula 1 drivers", created: "2026-12-28", mix: ["likely", "save", "rated", "team", "knockout"], pics: shelf("f1") },
  { id: "dogs", title: "Best dog", created: "2026-12-26", mix: ["likely", "last", "wheel", "save", "knockout"], pics: shelf("dogs") },
  { id: "heroes", title: "Hottest superhero", created: "2026-12-27", mix: ["likely", "smash", "save", "team", "knockout"], pics: named("Gal Gadot", "Henry Cavill", "Scarlett Johansson", "Chris Hemsworth", "Margot Robbie", "Jason Momoa", "Zendaya", "Robert Pattinson", "Natalie Portman", "Michael B. Jordan", "Idris Elba", "Pedro Pascal") },
  { id: "nba", title: "Best basketball player", created: "2026-12-28", mix: ["rated", "team", "save", "last", "king"], pics: shelf("nba") },
  { id: "places", title: "Dream trip", created: "2026-12-27", mix: ["save", "rated", "last", "rank"], pics: shelf("places") },
  { id: "cats", title: "Best cat", created: "2026-12-27", mix: ["save", "likely", "mini", "king"], pics: shelf("cats") },
  { id: "cute", title: "Cutest animal", created: "2026-12-27", mix: ["save", "likely", "wheel", "last", "knockout"], pics: shelf("cute") },
  { id: "wild", title: "Coolest animal", created: "2026-12-27", mix: ["likely", "mini", "save", "rated", "king"], pics: shelf("wild") },
];
// The ones whose photos aren't there yet stay out.
export const OURS = ours.filter((s) => s.pics.length >= 10);
export const ourSet = (id: string): PhotoSet | null => {
  const s = OURS.find((x) => x.id === id);
  return s ? { id: s.id, title: s.title, mix: s.mix, author: null, authorId: null, plays: 0, pics: s.pics } : null;
};
/** What to play after this one: the next few of ours, around in a circle, so every set leads somewhere else. */
export const after = (id: string, n = 8): SetCard[] => {
  const at = OURS.findIndex((s) => s.id === id) + 1;
  return [...OURS.slice(at), ...OURS.slice(0, at)].filter((s) => s.id !== id).slice(0, n).map((s) => toCard(ourSet(s.id)!, 0));
};

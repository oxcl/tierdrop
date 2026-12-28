/** Everyone and everything in our own sets, one page each, and who they can face. Only the Worker loads this. */
import { slugOf } from "./names.ts";
import { OURS } from "./ours.ts";
import type { Credit, Pic } from "./types.ts";

export type Who = { slug: string; name: string; pic: Pic & Partial<Credit>; /** Where they are in each set. Results count by that. */ sets: { id: string; title: string; at: number }[] };
/** Just enough to show somebody and lead to them. */
export type Face = Pic & { slug: string };

export const WHO = new Map<string, Who>();
for (const s of OURS) s.pics.forEach((pic, at) => {
  const slug = slugOf(pic.name);
  const who = WHO.get(slug) ?? { slug, name: pic.name, pic, sets: [] };
  who.sets.push({ id: s.id, title: s.title, at });
  WHO.set(slug, who);
});

export const face = ({ slug, name, pic: { src, at, fit, wide } }: Who): Face => ({ slug, name, src, at, fit, wide });
/** Pizza can't face a pop star: they have to be in a set together. */
export const together = (a: Who, b: Who) => a !== b && a.sets.some((s) => b.sets.some((x) => x.id === s.id));

/** Who to face next: the ones around them in their sets, from every set in turn. */
export function rivals(who: Who, most = 12): Who[] {
  const found = new Set<Who>();
  const longest = Math.max(...who.sets.map((s) => OURS.find((x) => x.id === s.id)!.pics.length));
  for (let far = 1; far < longest && found.size < most; far++) for (const { id, at } of who.sets) {
    const pics = OURS.find((x) => x.id === id)!.pics;
    if (far < pics.length) found.add(WHO.get(slugOf(pics[(at + far) % pics.length].name))!);
  }
  found.delete(who);
  return [...found].slice(0, most);
}

/** A few for the front page. They're different every day. */
export const ofTheDay = (day: number, n = 10): [Face, Face][] => Array.from({ length: n }, (_, k) => {
  const { pics } = OURS[(day * 3 + k) % OURS.length];
  const at = (day * 5 + k * 7) % pics.length;
  return [pics[at], pics[(at + 1 + (day % 3)) % pics.length]].map((p) => face(WHO.get(slugOf(p.name))!)) as [Face, Face];
});

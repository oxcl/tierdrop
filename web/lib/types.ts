import type { GameId } from "./games.ts";

/** wide: shown whole, with black around it, because cropping it hides what it is.
 * safe: somebody's own photo. Nobody looked at how to crop it, so it's never cropped.
 * at, fit: where the face is, and how much wider than high a crop may get before it cuts into it.
 * tiny: a blurred preview that comes with the page, for the moment before the photo is there. */
export type Shot = { src: string; at?: string; fit?: number; tiny?: string; wide?: boolean; safe?: boolean };
/** `more` are other photos of the same one, to swipe through. */
export type Pic = Shot & { name: string; more?: Shot[] };
/** Whoever wins most often in a set, and in how many percent of the games. */
export type Top = Pic & { share: number };
/** `mix` is what it's played with, in order. Whoever made the set chose that. */
export type PhotoSet = { id: string; title: string; mix: GameId[]; author: string | null; authorId: string | null; plays: number; pics: Pic[]; top?: Top };
/** Enough of a set to show it on the front page. `heat` is how often it was played lately, `faces` are the first few in it. */
export type SetCard = Omit<PhotoSet, "pics"> & { heat: number; created: number; cover: Shot; faces: Pic[]; count: number };

/** Who took a photo. Ours have it, because their licences ask for it. */
export type Credit = { page: string; by: string; licence: string };
export const toCard = ({ pics, ...rest }: PhotoSet, created: number): SetCard => {
  const { src, at, tiny, wide, safe } = pics[0];
  // Only what's on screen first needs its preview.
  return { ...rest, heat: 0, created, cover: { src, at, tiny, wide, safe }, faces: pics.slice(0, 6).map((p, k) => ({ name: p.name, src: p.src, at: p.at, wide: p.wide, safe: p.safe, tiny: k < 2 ? p.tiny : undefined })), count: pics.length };
};

import photos from "./photos.json";

/** wide: shown whole, with black around it, because cropping it hides what it is.
 * tiny: a blurred preview that comes with the page, for the moment before the photo is there. */
export type Shot = { src: string; at?: string; tiny?: string; wide?: boolean };
/** `more` are other photos of the same one, to swipe through. */
export type Pic = Shot & { name: string; more?: Shot[] };
export type PhotoSet = { id: string; title: string; author: string | null; authorId: string | null; plays: number; pics: Pic[] };
/** Enough of a set to show it in a row of them. */
export type SetCard = Omit<PhotoSet, "pics"> & { cover: Shot; count: number };

type Credit = { page: string; by: string; licence: string };
type Ours = { id: string; name: string; pics: (Pic & Credit & { more?: (Shot & Credit)[] })[] };
/** The sets that come with the site. */
export const OURS = photos as Ours[];
export const ourSet = (id: string): PhotoSet | null => {
  const s = OURS.find((x) => x.id === id);
  return s ? { id: s.id, title: s.name, author: null, authorId: null, plays: 0, pics: s.pics } : null;
};

export const SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
export const HOST = SITE.replace(/^https?:\/\//, "");
export const CONTACT = process.env.CONTACT_EMAIL ?? "";
export const TIER_COLORS = ["#ff5a5f", "#ff9a3d", "#ffc53d", "#2bcb92", "#4a9bff"];
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.codePointAt(0)!) >>> 0, 7);
/** [background, darker edge]. White display text is readable on all of them. */
export const POSTERS = [["#e8434a", "#b52b32"], ["#2f7df6", "#1c5bc2"], ["#0e9f93", "#08766d"], ["#7244db", "#5229ad"], ["#d8408c", "#a92668"], ["#e0651a", "#ad480b"], ["#2f9150", "#1f6b39"], ["#4146d6", "#2c30a6"]] as const;
export const poster = (id: string) => POSTERS[hash(id) % POSTERS.length];
/** Backgrounds for items with no picture. */
export const TILE_COLORS = ["#ff8f92", "#ffb469", "#ffd665", "#6fe0b5", "#85bbff", "#b79bff", "#ff9fce", "#72dbe6"];
export const tileColor = (name: string) => TILE_COLORS[hash(name) % TILE_COLORS.length];
/** The poster colours as CSS variables. */
export const posterVars = (id: string) => ({ "--poster": poster(id)[0], "--poster-d": poster(id)[1] }) as Record<string, string>;

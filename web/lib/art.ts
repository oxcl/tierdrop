import type { Item } from "./types.ts";

/** An emoji's file name. Text and keyboards disagree about the invisible "show as picture" mark, so it's left out. */
export const emojiFile = (emoji: string) => [...emoji].map((c) => c.codePointAt(0)!.toString(16)).filter((c) => c !== "fe0f").join("-");
export const emojiArt = (emoji: string) => `/e/${emojiFile(emoji)}.webp`;

/** Where an item's sticker lives, if it has one: an upload, a logo or emoji art. */
export const artOf = (item: Item) => (item.image?.startsWith("logo-") ? `/logo/${item.image.slice(5)}.webp` : item.image ? `/i/${item.image}` : item.emoji ? emojiArt(item.emoji) : "");

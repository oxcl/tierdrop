import type { IconifyJSON } from "@iconify/types";
import sharp from "sharp";
import { looks } from "./photo.ts";
import { isEmojiName } from "./suggest.ts";

/**
 * Well-known logos, so a list of browsers or streaming services looks right without uploading anything.
 * Full-colour ones come from gilbarbara/logos, the rest are one-colour marks from Simple Icons. Both sets are CC0. The brands still own their logos.
 */
type Source = { svg: () => string; colour: boolean };
let all: Promise<Map<string, Source>> | undefined;
const art = new Map<string, Promise<Buffer>>();
const key = (s: string) => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replaceAll("+", "plus").replaceAll("&", "and").replace(/[^a-z0-9]/g, "");

async function load() {
  const out = new Map<string, Source>();
  const set = (await import("@iconify-json/logos/icons.json", { with: { type: "json" } })).default as IconifyJSON;
  const simple = Object.values(await import("simple-icons")) as { title: string; hex: string; path: string }[];
  for (const i of simple) if (i?.path) out.set(key(i.title), { colour: false, svg: () => `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900" viewBox="0 0 24 24"><path fill="#${i.hex}" d="${i.path}"/></svg>` });
  // Icons beat wordmarks, because thin lettering is hard to read on a small sticker.
  const names = Object.keys(set.icons);
  for (const n of [...names.filter((x) => !x.endsWith("-icon")), ...names.filter((x) => x.endsWith("-icon"))]) {
    if (n.includes("monochrome")) continue;
    const i = set.icons[n];
    const [w, h] = [i.width ?? set.width ?? 256, i.height ?? set.height ?? 256];
    const id = key(n.replace(/-icon$/, ""));
    if (w > h * 1.9 && out.has(id)) continue;
    out.set(id, { colour: true, svg: () => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w * 4}" height="${h * 4}" viewBox="0 0 ${w} ${h}">${i.body}</svg>` });
  }
  return out;
}

const MAKER = /^(google|microsoft|apple|mozilla|adobe|amazon|the)\s+/i;
const KIND = /\s+(browser|app|logo|tv|plus|max|studios?|music)$/i;

async function find(name: string): Promise<string | null> {
  const sets = await (all ??= load());
  const known = (xs: string[]) => xs.map(key).filter((k) => k.length > 1 && sets.has(k));
  const tries = known([name, name.replace(MAKER, ""), `microsoft ${name}`, `google ${name}`, `apple ${name}`]);
  // The full-colour version, if any spelling of the name has one.
  const k = tries.find((k) => sets.get(k)!.colour) ?? tries[0] ?? known([name.replace(KIND, "")])[0];
  return k ? `logo-${k}` : null;
}

/** Logos for the items of a list that is clearly about brands, by name. "Apple" next to "Banana" stays a fruit. */
export async function logosFor(names: string[]): Promise<Record<string, string>> {
  const found = await Promise.all(names.map(async (name) => ({ name, id: await find(name) })));
  const hits = found.filter((x) => x.id);
  const clear = hits.filter((x) => !isEmojiName(x.name));
  if (clear.length < 2 || hits.length < names.length * 0.5) return {};
  return Object.fromEntries(hits.map((x) => [x.name, x.id!]));
}

export const isLogo = async (id: string) => id.startsWith("logo-") && (await (all ??= load())).has(id.slice(5));

export async function logoArt(id: string): Promise<Buffer | null> {
  const src = (await (all ??= load())).get(id.slice(5));
  if (!src) return null;
  let hit = art.get(id);
  if (!hit) art.set(id, (hit = sharp(Buffer.from(src.svg())).png().toBuffer().then(looks).then((l) => l[l.best]!)));
  return hit;
}

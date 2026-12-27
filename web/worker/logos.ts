import known from "../lib/logos.json";
import { key } from "../lib/logos.ts";
import { isEmojiName } from "../lib/suggest.ts";

/** Every logo we have. 1 is full colour, 0 a one-colour mark. */
const LOGOS = known as Record<string, 0 | 1>;
const has = (k: string) => Object.hasOwn(LOGOS, k);
const MAKER = /^(google|microsoft|apple|mozilla|adobe|amazon|the)\s+/i;
const KIND = /\s+(browser|app|logo|tv|plus|max|studios?|music)$/i;

function find(name: string): string | null {
  const known = (xs: string[]) => xs.map(key).filter((k) => k.length > 1 && has(k));
  const tries = known([name, name.replace(MAKER, ""), `microsoft ${name}`, `google ${name}`, `apple ${name}`]);
  // The full-colour version, if any spelling of the name has one.
  const k = tries.find((k) => LOGOS[k]) ?? tries[0] ?? known([name.replace(KIND, "")])[0];
  return k ? `logo-${k}` : null;
}

/** Logos for the items of a list that is clearly about brands, by name. "Apple" next to "Banana" stays a fruit. */
export function logosFor(names: string[]): Record<string, string> {
  const hits = names.map((name) => ({ name, id: find(name) })).filter((x) => x.id);
  const clear = hits.filter((x) => !isEmojiName(x.name));
  if (clear.length < 2 || hits.length < names.length * 0.5) return {};
  return Object.fromEntries(hits.map((x) => [x.name, x.id!]));
}

export const isLogo = (id: string) => id.startsWith("logo-") && has(id.slice(5));

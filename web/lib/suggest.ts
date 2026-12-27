import emojilib from "emojilib" with { type: "json" };

const STOP = new Set("the a an of and or in on to for with my your its it is best worst very new old big small one two no not good bad great".split(" "));
const words = (s: string) => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const single = (w: string) => (w.length > 4 && w.endsWith("ies") ? `${w.slice(0, -3)}y` : w.length > 3 && w.endsWith("oes") ? w.slice(0, -2) : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);

/** keyword -> emoji, strongest claim first: an emoji's own name beats a loose tag. */
let index: Map<string, [string, number][]> | undefined;
function lookup() {
  if (index) return index;
  index = new Map();
  for (const [emoji, tags] of Object.entries(emojilib as Record<string, string[]>)) {
    if (/[\u{1F3FB}-\u{1F3FF}]/u.test(emoji)) continue;
    const add = (key: string, strength: number) => {
      const list = index!.get(key) ?? [];
      if (!list.some(([e]) => e === emoji)) list.push([emoji, strength]);
      index!.set(key, list);
    };
    tags.forEach((tag, k) => {
      const parts = words(tag.replaceAll("_", " ")).map(single);
      if (!parts.length) return;
      add(parts.join(" "), k === 0 ? 3 : 1 / (1 + k * 0.1));
      // "chocolate" should find "chocolate bar", less surely than an exact name.
      if (k === 0 && parts.length > 1) parts.forEach((x) => x.length > 3 && !STOP.has(x) && add(x, 1.6 / parts.length + 0.1));
    });
  }
  for (const list of index.values()) list.sort((x, y) => y[1] - x[1]);
  return index;
}

/** Things people often rank that the emoji names don't cover, or get wrong. Keys are singular. */
const KNOWN: Record<string, string> = Object.fromEntries(
  `☕ coffee espresso latte cappuccino|🍝 lasagne lasagna spaghetti pasta carbonara|🌽 sweetcorn corn|🐟 anchovy|🏎️ ferrari formula f1 lamborghini|⛏️ minecraft|🥤 cola pepsi soda coke sprite fanta
   |🎬 film movie cinema|📺 netflix show series sitcom|🎤 singer rapper|🎸 rock band|🎮 xbox playstation nintendo videogame|⚽ soccer|🔵 blue|🔴 red|🟢 green|🟡 yellow|🟠 orange|🟣 purple|⚫ black|⚪ white
   |🧀 cheese|🍗 kfc nugget wing|🍔 mcdonald burger|🐾 paw|🧙 wizard potter gandalf|🦸 superhero marvel|🕷️ spiderman|🧸 paddington teddy|🚀 star wars space|🦖 jurassic dinosaur|🏖️ beach holiday|💤 nap sleep
   |📱 iphone tiktok instagram phone|🧋 boba|🥙 kebab gyro doner|🍲 curry stew soup|🥪 sandwich|🍚 rice|🥗 salad|🫓 naan|🧈 butter|🥔 potato|🍷 wine|🍺 beer|🎹 piano|📚 book|🧽 cleaning`
    .split("|").flatMap((row) => { const [emoji, ...keys] = row.trim().split(/\s+/); return keys.map((k) => [k, emoji]); }),
);

/** Whether something is an emoji's very own name, like "orange" or "apple". */
export const isEmojiName = (name: string) => { const hit = lookup().get(words(name).map(single).join(" "))?.[0]; return !!hit && hit[1] >= 0.85; };

/** The emoji that best fits an item's name, or null when nothing fits well. */
export function suggest(name: string): string | null {
  const w = words(name).map(single);
  if (!w.length) return null;
  const find = (key: string): [string, number] | undefined => (Object.hasOwn(KNOWN, key) ? [KNOWN[key], 2.5] : lookup().get(key)?.[0]);
  const whole = find(w.join(" "));
  if (whole) return whole[0];
  // The last word usually says what a thing is ("dark chocolate", "night bus"), so it wins ties.
  let best: [string, number] | undefined;
  w.forEach((x, k) => {
    if (STOP.has(x) || x.length < 3) return;
    const hit = find(x);
    if (hit && (!best || hit[1] + k * 0.3 > best[1])) best = [hit[0], hit[1] + k * 0.3];
  });
  return best && best[1] >= 0.8 ? best[0] : null;
}

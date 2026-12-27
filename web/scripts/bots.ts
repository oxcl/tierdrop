// Development only: fills a LOCAL database with simulated players so crowd features can be seen.
import { next, rng, type Round } from "../lib/engine.ts";
import { answer } from "./sim-player.ts";

const url = process.env.SEED_URL ?? "http://localhost:3000";
if (!/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url + "/")) throw new Error("Never run this against a real site: the plays are fake.");
const call = async (path: string, token = "", body?: unknown, ip = "") => {
  const res = await fetch(`${url}/api${path}`, {
    method: body ? "POST" : "GET", body: body ? JSON.stringify(body) : undefined,
    headers: { "content-type": "application/json", "x-tierdrop-app": "1", authorization: `Bearer ${token}`, "cf-connecting-ip": ip },
  });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return res.json() as Promise<any>;
};
const { lists } = await call("/lists");
const tokens = await Promise.all(Array.from({ length: 24 }, async (_, k) => (await call("/session", "", {}, `bot-${k}`)).token));
for (const [l, card] of lists.entries()) {
  const list = await call(`/lists/${card.id}`);
  const n = list.items.length;
  const base = rng(l + 1);
  const taste = Array.from({ length: n }, () => base() * 4 - 2);
  for (const [t, token] of tokens.entries()) {
    const rand = rng(l * 1000 + t);
    const own = taste.map((x) => x + rand() * 2.4 - 1.2);
    const rounds: Round[] = [];
    for (let q; (q = next(n, list.games, rounds, rand)); ) rounds.push(answer(q, own, rand));
    await call("/plays", token, { listId: card.id, rounds });
  }
}
console.log(`${tokens.length} simulated players on ${lists.length} lists`);
export {};

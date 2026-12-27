import { exports } from "cloudflare:workers";
import { beforeAll, expect, test } from "vitest";
import { setUp } from "./call";
import type { Rope } from "../worker/tug.ts";

beforeAll(setUp);

async function grab(code: string) {
  const res = await exports.default.fetch(new Request(`https://x/tug/${code}?set=men`, { headers: { upgrade: "websocket" } }));
  const ws = res.webSocket!;
  let now!: Rope;
  ws.accept();
  ws.addEventListener("message", (e) => { now = JSON.parse(e.data as string); });
  const until = async (ok: (r: Rope) => boolean) => { for (let k = 0; k < 400; k++) { if (now && ok(now)) return now; await new Promise((r) => setTimeout(r, 10)); } throw new Error(`Stuck: ${JSON.stringify(now)}`); };
  return { say: (m: object) => ws.send(JSON.stringify(m)), until, close: () => ws.close() };
}

test("two phones pull until one side wins twice", async () => {
  const a = await grab("BCDFG");
  a.say({ go: 1 });
  expect(await a.until((r) => r.set === "men")).toMatchObject({ phase: "lobby", crowd: [1, 0], you: 0 });
  const b = await grab("BCDFG");
  expect(await b.until(() => true)).toMatchObject({ crowd: [1, 1], you: 1, set: "men" });
  a.say({ go: 1 });
  for (const n of [1, 2]) {
    await b.until((r) => r.phase === "pull");
    // A machine gun counts for no more than quick fingers do.
    b.say({ tap: 9999 });
    expect((await b.until((r) => r.pull < 0)).pull).toBeGreaterThan(-200);
    while ((await b.until(() => true)).phase === "pull") { b.say({ tap: 2 }); await new Promise((r) => setTimeout(r, 80)); }
    expect((await a.until((r) => r.score[1] === n)).pull).toBe(-100);
  }
  expect(await a.until((r) => r.phase === "over")).toMatchObject({ score: [0, 2] });
  b.close();
  expect(await a.until((r) => r.phase === "lobby")).toMatchObject({ crowd: [1, 0], score: [0, 0] });
  a.close();
}, 20_000);

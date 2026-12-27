import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";
import { GAMES, type Round, next, rng } from "../lib/engine";
import { answer } from "../scripts/sim-player";

process.env.PGLITE_DIR = "memory://";
process.env.ADMIN_TOKEN = "a-long-admin-token-for-tests";
let api: typeof import("../app/api/[...path]/route");
beforeAll(async () => { api = await import("../app/api/[...path]/route"); });

async function call(method: "GET" | "POST" | "PATCH" | "DELETE", path: string, token = "", body?: unknown, headers: Record<string, string> = {}) {
  const res = await api[method](new Request(`http://x/api${path}`, {
    method, body: body === undefined ? undefined : body instanceof Uint8Array ? (body as any) : JSON.stringify(body),
    headers: { "content-type": "application/json", "x-tierdrop-app": "1", ...(token && { authorization: `Bearer ${token}` }), ...headers },
  }));
  return { status: res.status, body: await res.json(), headers: res.headers };
}
const person = async () => (await call("POST", "/session", "", {})).body as { token: string; user: { id: string } };
const draft = (over = {}) => ({ title: "Test list", items: ["A", "B", "C", "D", "E", "F"].map((name) => ({ name })), games: GAMES, ...over });
function play(n: number, seed: number, taste = Array.from({ length: n }, (_, k) => -k * 2)) {
  const rand = rng(seed);
  const rounds: Round[] = [];
  for (let q; (q = next(n, GAMES, rounds, rand)); ) rounds.push(answer(q, taste, rand));
  return rounds;
}

describe("api", () => {
  it("keeps the browser token out of the response body", async () => {
    const res = await call("POST", "/session", "", {}, { "x-tierdrop-app": "" });
    expect(res.body.token).toBeUndefined();
    expect(res.headers.get("set-cookie")).toMatch(/HttpOnly/i);
  });
  it("validates lists", async () => {
    const { token } = await person();
    expect((await call("POST", "/lists", "", draft())).status).toBe(401);
    for (const bad of [{ title: "" }, { items: [{ name: "A" }] }, { items: ["A", "a", "B", "C"].map((name) => ({ name })) }, { games: ["nope"] }, { items: [..."ABCD"].map((name) => ({ name, image: "stolen" })) }])
      expect((await call("POST", "/lists", token, draft(bad))).status).toBe(400);
    expect((await call("POST", "/lists", token, draft())).status).toBe(201);
    expect((await call("POST", "/lists", token, draft(), { "content-type": "text/plain" })).status).toBe(400);
  });
  it("checks that uploads really are pictures", async () => {
    const { token } = await person();
    const up = (b: number[]) => call("POST", "/images", token, new Uint8Array(b), { "content-type": "image/jpeg" });
    expect((await up([60, 115, 118, 103])).status).toBe(400);
    // Starts like a JPEG, but isn't one.
    expect((await up([0xff, 0xd8, 0xff, 0xe0, 1])).status).toBe(400);
    const ok = await up([...(await sharp({ create: { width: 90, height: 60, channels: 3, background: "#3a7" } }).jpeg().toBuffer())]);
    expect(ok.status).toBe(201);
    expect(ok.body.photo).toBe(ok.body.id);
    expect((await call("POST", "/lists", token, draft({ items: [{ name: "A", image: "logo-firefox" }, { name: "B" }, { name: "C" }, { name: "D" }] }))).status).toBe(201);
    expect((await call("POST", "/lists", token, draft({ items: [{ name: "A", image: "logo-nope" }, { name: "B" }, { name: "C" }, { name: "D" }] }))).status).toBe(400);
    const items = [{ name: "A", image: ok.body.id }, { name: "B" }, { name: "C" }, { name: "D" }];
    expect((await call("POST", "/lists", token, draft({ items }))).status).toBe(201);
    expect((await call("POST", "/lists", (await person()).token, draft({ items }))).status).toBe(400);
  });
  it("scores plays, builds the crowd from first runs only, and compares friends", async () => {
    const maker = await person();
    const { id } = (await call("POST", "/lists", maker.token, draft())).body;
    let first = "";
    for (let k = 0; k < 3; k++) {
      const p = await person();
      const res = await call("POST", "/plays", p.token, { listId: id, rounds: play(6, k + 1) });
      expect(res.status).toBe(201);
      first ||= res.body.id;
      await call("POST", "/plays", p.token, { listId: id, rounds: play(6, k + 50) });
    }
    const list = (await call("GET", `/lists/${id}`)).body;
    expect(list.players).toBe(3);
    expect(list.crowd[0]).toBe(0);
    expect(list.votes.every(([a, b, w, n]: number[]) => a < b && w <= n && n <= 3)).toBe(true);
    const mine = (await call("POST", "/plays", maker.token, { listId: id, vs: first, rounds: play(6, 9, [0, 2, 4, 6, 8, 10]) })).body.id;
    const r = (await call("GET", `/plays/${mine}`)).body;
    expect(r.order[0]).toBe(5);
    expect(r.vs.match).toBeLessThan(40);
    expect(r.hotTake).not.toBeNull();
    expect(r.vs.clash).not.toBeNull();
    expect(r.grid).toMatch(/^Test list\n👑 F\n🟥 /);
    const rounds = play(6, 1);
    expect((await call("POST", "/plays", maker.token, { listId: id, rounds: rounds.slice(0, -1) })).status).toBe(400);
    expect((await call("POST", "/plays", maker.token, { listId: id, rounds: [{ g: "duel", i: [0, 99], a: [0] }, ...rounds] })).status).toBe(400);
  });
  it("hides a list after three different reporters, and an admin can restore it", async () => {
    const maker = await person();
    const { id } = (await call("POST", "/lists", maker.token, draft({ title: "Reported" }))).body;
    const nag = await person();
    for (let k = 0; k < 4; k++) await call("POST", "/reports", nag.token, { kind: "list", id, reason: "x" });
    expect((await call("GET", `/lists/${id}`)).status).toBe(200);
    for (let k = 0; k < 2; k++) await call("POST", "/reports", (await person()).token, { kind: "list", id, reason: "x" });
    expect((await call("GET", `/lists/${id}`)).status).toBe(404);
    expect((await call("GET", "/admin/reports", maker.token)).status).toBe(403);
    expect((await call("GET", "/admin/reports", process.env.ADMIN_TOKEN)).body[0].reports).toBe(3);
    await call("POST", "/admin/moderate", process.env.ADMIN_TOKEN, { action: "restore", id });
    expect((await call("GET", `/lists/${id}`)).status).toBe(200);
  });
  it("serves one featured list a day and counts streaks", async () => {
    const maker = await person();
    expect((await call("GET", "/daily")).body.daily).toBeNull();
    const { id } = (await call("POST", "/lists", maker.token, draft({ title: "Daily one" }))).body;
    expect((await call("GET", "/daily")).body.daily).toBeNull();
    await call("POST", "/admin/moderate", process.env.ADMIN_TOKEN, { action: "feature", id });
    const p = await person();
    expect((await call("GET", "/daily", p.token)).body.daily).toMatchObject({ list: { id }, streak: 0, played: null, playersToday: 0 });
    const played = (await call("POST", "/plays", p.token, { listId: id, rounds: play(6, 3) })).body.id;
    expect((await call("GET", "/daily", p.token)).body.daily).toMatchObject({ streak: 1, played, playersToday: 1 });
    const { q } = await import("../lib/db");
    const older = (await call("POST", "/lists", maker.token, draft({ title: "Daily two" }))).body.id;
    await q("insert into dailies values ((now() at time zone 'utc')::date - 1, $1)", [older]);
    const y = (await call("POST", "/plays", p.token, { listId: older, rounds: play(6, 4) })).body.id;
    await q("update plays set created_at = created_at - interval '1 day' where id = $1", [y]);
    expect((await call("GET", "/daily", p.token)).body.daily.streak).toBe(2);
    expect((await call("GET", "/daily", maker.token)).body.daily.streak).toBe(0);
    // Finished just after midnight: still yesterday's.
    await q("update plays set created_at = ((now() at time zone 'utc')::date + interval '10 minutes') at time zone 'utc' where id = $1", [y]);
    expect((await call("GET", "/daily", p.token)).body.daily.streak).toBe(2);
    // Three accounts can't take it down, an admin can, and another list steps in.
    for (let k = 0; k < 3; k++) await call("POST", "/reports", (await person()).token, { kind: "list", id, reason: "spam" });
    expect((await call("GET", "/daily")).body.daily.list.id).toBe(id);
    await call("POST", "/admin/moderate", process.env.ADMIN_TOKEN, { action: "feature", id: older });
    await call("POST", "/admin/moderate", process.env.ADMIN_TOKEN, { action: "hide", id });
    expect((await call("GET", "/daily")).body.daily.list.id).toBe(older);
  });
  it("suggests fitting emoji and draws them as stickers", async () => {
    const names = ["Pizza", "Tacos", "Cherries", "Dark chocolate", "Sushi", "Paddington 2", "Zxqv"];
    const { emoji } = (await call("POST", "/emoji", "", { names })).body;
    expect(emoji.slice(0, 5)).toEqual(["🍕", "🌮", "🍒", "🍫", "🍣"]);
    expect(emoji[6]).toBeNull();
    expect((await call("POST", "/emoji", "", { names: ["Milk chocolate"], used: ["🍫"] })).body.emoji).toEqual([null]);
    const { sticker } = await import("../lib/sticker");
    for (const e of ["🍕", "🌶️", "🌶", "☀", "🇫🇷", "❤️"]) expect((await sticker(e))?.length, e).toBeGreaterThan(2000);
    expect(await sticker("../../package")).toBeNull();
    expect(await sticker("A")).toBeNull();
  });
  it("blocks people, stops strangers deleting lists, and erases everything on request", async () => {
    const maker = await person();
    const other = await person();
    const { id } = (await call("POST", "/lists", maker.token, draft({ title: "Unique zebra" }))).body;
    const find = async (t: string) => (await call("GET", "/lists?q=zebra", t)).body.lists.length;
    expect(await find(other.token)).toBe(1);
    await call("POST", "/blocks", other.token, { id: maker.user.id });
    expect(await find(other.token)).toBe(0);
    expect((await call("DELETE", `/lists/${id}`, other.token)).status).toBe(404);
    expect((await call("DELETE", "/me", maker.token)).status).toBe(200);
    expect((await call("GET", `/lists/${id}`)).status).toBe(404);
    expect((await call("GET", "/me", maker.token)).status).toBe(401);
  });
});

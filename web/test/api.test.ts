import { env, exports } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { GAMES, type Round, next, rng } from "../lib/engine";
import { answer } from "../scripts/sim-player";
import { q } from "../worker/db";
import { call, person, setUp } from "./call";

const DAY = 86_400_000;
const today = Math.floor(Date.now() / DAY);
const ADMIN = env.ADMIN_TOKEN;
beforeAll(setUp);

/** The start of a PNG of this size, which is all the server looks at. */
const png = (w: number, h: number) => { const b = new Uint8Array(64); b.set([0x89, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]); new DataView(b.buffer).setUint32(16, w); new DataView(b.buffer).setUint32(20, h); return b; };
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
  it("only takes finished stickers as uploads, and serves them back", async () => {
    const { token } = await person();
    const up = (b: Uint8Array) => call("POST", "/images", token, b, { "content-type": "image/png" });
    for (const bad of [new Uint8Array([60, 115, 118, 103]), png(481, 480), new Uint8Array(500)]) expect((await up(bad)).status).toBe(400);
    expect((await up(new Uint8Array(1_100_000))).status).toBe(413);
    const ok = await up(png(480, 480));
    expect(ok.status).toBe(201);
    const back = await exports.default.fetch(`https://x/i/${ok.body.id}`);
    expect([back.status, back.headers.get("content-type"), (await back.arrayBuffer()).byteLength]).toEqual([200, "image/png", 64]);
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
    expect((await call("GET", "/admin/reports", ADMIN)).body[0].reports).toBe(3);
    await call("POST", "/admin/moderate", ADMIN, { action: "restore", id });
    expect((await call("GET", `/lists/${id}`)).status).toBe(200);
  });
  it("serves one featured list a day and counts streaks", async () => {
    const maker = await person();
    expect((await call("GET", "/daily")).body.daily).toBeNull();
    const { id } = (await call("POST", "/lists", maker.token, draft({ title: "Daily one" }))).body;
    expect((await call("GET", "/daily")).body.daily).toBeNull();
    await call("POST", "/admin/moderate", ADMIN, { action: "feature", id });
    const p = await person();
    expect((await call("GET", "/daily", p.token)).body.daily).toMatchObject({ list: { id }, streak: 0, played: null, playersToday: 0 });
    const played = (await call("POST", "/plays", p.token, { listId: id, rounds: play(6, 3) })).body.id;
    expect((await call("GET", "/daily", p.token)).body.daily).toMatchObject({ streak: 1, played, playersToday: 1 });
    const older = (await call("POST", "/lists", maker.token, draft({ title: "Daily two" }))).body.id;
    await q("insert into dailies values (?, ?)", today - 1, older);
    const y = (await call("POST", "/plays", p.token, { listId: older, rounds: play(6, 4) })).body.id;
    await q("update plays set created_at = created_at - ? where id = ?", DAY, y);
    expect((await call("GET", "/daily", p.token)).body.daily.streak).toBe(2);
    expect((await call("GET", "/daily", maker.token)).body.daily.streak).toBe(0);
    // Finished just after midnight: still yesterday's.
    await q("update plays set created_at = ? where id = ?", today * DAY + 600_000, y);
    expect((await call("GET", "/daily", p.token)).body.daily.streak).toBe(2);
    // Three accounts can't take it down, an admin can, and another list steps in.
    for (let k = 0; k < 3; k++) await call("POST", "/reports", (await person()).token, { kind: "list", id, reason: "spam" });
    expect((await call("GET", "/daily")).body.daily.list.id).toBe(id);
    await call("POST", "/admin/moderate", ADMIN, { action: "feature", id: older });
    await call("POST", "/admin/moderate", ADMIN, { action: "hide", id });
    expect((await call("GET", "/daily")).body.daily.list.id).toBe(older);
  });
  it("suggests fitting emoji", async () => {
    const names = ["Pizza", "Tacos", "Cherries", "Dark chocolate", "Sushi", "Paddington 2", "Zxqv"];
    const { emoji } = (await call("POST", "/emoji", "", { names })).body;
    expect(emoji.slice(0, 5)).toEqual(["🍕", "🌮", "🍒", "🍫", "🍣"]);
    expect(emoji[6]).toBeNull();
    expect((await call("POST", "/emoji", "", { names: ["Milk chocolate"], used: ["🍫"] })).body.emoji).toEqual([null]);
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
  it("renders pages for people, link previews and the app's own navigation", async () => {
    const { token, user } = await person();
    const { id } = (await call("POST", "/lists", token, draft({ title: "</script><b>$& & co" }))).body;
    const get = (path: string) => exports.default.fetch(`https://x${path}`, { redirect: "manual", headers: { authorization: `Bearer ${token}` } });
    const html = await (await get(`/l/${id}`)).text();
    expect(html).toContain("<title>&#60;/script&#62;&#60;b&#62;$&#38; &#38; co | Tierdrop</title>");
    expect(html).not.toContain("</script><b>");
    expect(html).toContain('<nav class="top">');
    const page = (await (await get(`/_page/l/${id}?new`)).json()) as any;
    expect(page).toMatchObject({ path: `/l/${id}?new`, view: { kind: "list", isNew: true, list: { authorId: user.id } } });
    for (const path of ["/", "/create", "/me", "/privacy", "/terms"]) expect((await get(path)).status, path).toBe(200);
    for (const path of ["/nope", "/l/nope", "/r/nope", "/g/nope/card", "/i/nope", "/ads.txt"]) expect((await get(path)).status, path).toBe(404);
    const { code } = (await call("POST", "/parties", token, { listId: id, name: "Ana" })).body;
    expect((await get(`/p/${code.toLowerCase()}`)).headers.get("location")).toBe(`/p/${code}`);
    const plain = (host: string) => exports.default.fetch(`http://${host}/create?a=1`, { redirect: "manual" });
    expect((await plain("tierdrop.test")).headers.get("location")).toBe("https://tierdrop.test/create?a=1");
    expect((await plain("10.0.2.2:3000")).status).toBe(200);
    expect((await get(`/p/${code}/qr`)).headers.get("content-type")).toBe("image/png");
  });
});

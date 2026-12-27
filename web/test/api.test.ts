import { env, exports } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { alike, fits } from "../lib/games";
import { call, person, setUp } from "./call";

const ADMIN = env.ADMIN_TOKEN;
beforeAll(setUp);

/** The start of a WebP of this size, which is all the server looks at. */
const webp = (w: number, h: number) => {
  const b = new Uint8Array(64);
  b.set([..."RIFF____WEBPVP8 "].map((c) => c.charCodeAt(0)));
  const v = new DataView(b.buffer);
  v.setUint16(26, w, true); v.setUint16(28, h, true);
  return b;
};
/** A JPEG with something else before the part that has its size. */
const jpeg = (w: number, h: number) => { const b = new Uint8Array(64); b.set([0xff, 0xd8, 0xff, 0xe0, 0, 6, 1, 2, 3, 4, 0xff, 0xc0, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255]); return b; };
const send = (token: string, b: Uint8Array) => call("POST", "/images", token, b, { "content-type": "image/jpeg" });
async function draft(token: string, over = {}) {
  const ids = await Promise.all([1, 2, 3, 4, 5].map(async () => (await send(token, jpeg(900, 1200))).body.id as string));
  return { title: "Test set", public: true, items: ["A", "B", "C", ""].map((name, k) => ({ name, shots: k ? [{ id: ids[k] }] : [{ id: ids[0], wide: true }, { id: ids[4] }] })), ...over };
}
const make = async (token: string, over = {}) => (await call("POST", "/sets", token, await draft(token, over))).body.id as string;
const DEAL = [2, 0, 1, 3];

describe("api", () => {
  it("keeps the browser token out of the response body", async () => {
    const res = await call("POST", "/session", "", {}, { "x-tierdrop-app": "" });
    expect(res.body.token).toBeUndefined();
    expect(res.headers.get("set-cookie")).toMatch(/HttpOnly/i);
  });
  it("takes photos that were made small first, and serves them back", async () => {
    const { token } = await person();
    for (const bad of [new Uint8Array([60, 115, 118, 103]), jpeg(1401, 900), webp(900, 1500), new Uint8Array(500)]) expect((await send(token, bad)).status).toBe(400);
    expect((await send(token, new Uint8Array(1_600_000))).status).toBe(413);
    for (const [b, type] of [[jpeg(1200, 900), "image/jpeg"], [webp(900, 1200), "image/webp"]] as const) {
      const ok = await send(token, b);
      expect(ok.status).toBe(201);
      const back = await exports.default.fetch(`https://x/i/${ok.body.id}`);
      expect([back.status, back.headers.get("content-type"), (await back.arrayBuffer()).byteLength]).toEqual([200, type, 64]);
    }
  });
  it("makes sets out of someone's own photos only", async () => {
    const [{ token, user }, other] = [await person(), await person()];
    const good = await draft(token);
    expect((await call("POST", "/sets", "", good)).status).toBe(401);
    for (const bad of [{ title: " " }, { items: good.items.slice(0, 3) }, { items: good.items.map((x) => ({ ...x, shots: [] })) }, { items: good.items.map((x) => ({ ...x, shots: [{ id: "stolen" }] })) }])
      expect((await call("POST", "/sets", token, { ...good, ...bad })).status).toBe(400);
    expect((await call("POST", "/sets", other.token, good)).status).toBe(400);
    const { id } = (await call("POST", "/sets", token, good)).body;
    const set = (await call("GET", `/sets/${id}`)).body;
    expect(set).toMatchObject({ title: "Test set", authorId: user.id, plays: 0 });
    expect(set.pics.map((p: any) => [p.name, !!p.wide, p.more?.length ?? 0])).toEqual([["A", true, 1], ["B", false, 0], ["C", false, 0], ["", false, 0]]);
  });
  it("lists public sets, and opens the others for whoever has the link", async () => {
    const { token } = await person();
    const [open, closed] = [await make(token), await make(token, { public: false })];
    const ids = (await call("GET", "/sets")).body.sets.map((s: any) => s.id);
    expect([ids.includes(open), ids.includes(closed)]).toEqual([true, false]);
    expect((await call("GET", `/sets/${closed}`)).status).toBe(200);
    expect((await call("GET", "/me", token)).body.sets.map((s: any) => s.id).sort()).toEqual([open, closed].sort());
    expect((await call("GET", "/sets")).body.ours.map((s: any) => s.id)).toEqual(expect.arrayContaining(["women", "men", "dogs", "cars"]));
  });
  it("counts everyone's first go, and says how many agree", async () => {
    const id = await make((await person()).token);
    const go = async (token: string, first: number) => (await call("POST", "/results", token, { set: id, game: "knockout", deal: DEAL, outcome: [[first, 1], [(first + 1) % 4, 2]] })).body;
    const [a, b, c] = [await person(), await person(), await person()];
    expect((await go(a.token, 0)).crowd).toEqual([null, null]);
    // Trying again doesn't count.
    for (let k = 0; k < 4; k++) expect((await go(a.token, 1)).crowd[0]).toBeNull();
    await go(b.token, 0);
    expect((await go(c.token, 1)).crowd).toEqual([33, null]);
    expect((await go(a.token, 0)).crowd).toEqual([67, null]);
    expect((await call("GET", `/sets/${id}`)).body.plays).toBe(3);
    for (const outcome of [[], [[9, 1]], [[0, 0]], [[0, 1], [0, 2]]]) expect((await call("POST", "/results", a.token, { set: id, game: "knockout", deal: DEAL, outcome })).status).toBe(400);
    expect((await call("POST", "/results", a.token, { set: "nope", game: "knockout", deal: DEAL, outcome: [[0, 1]] })).status).toBe(404);
    // Ours count too. What everyone did with whoever they got.
    let last: any;
    for (const [p, order] of [[a, [0, 1, 2]], [b, [0, 1, 2]], [c, [1, 0, 2]]] as const) last = await call("POST", "/results", p.token, { set: "women", game: "fmk", deal: [0, 1, 2], outcome: order.map((k, f) => [k, f]) });
    expect(last.body.crowd).toEqual([33, 33, 100]);
    expect((await call("GET", `/results/${last.body.id}`)).body).toMatchObject({ game: "fmk", deal: [0, 1, 2], set: { id: "women" } });
  });
  it("hides a set after three different reporters, and an admin can restore it", async () => {
    const maker = await person();
    const id = await make(maker.token);
    const one = await person();
    for (let k = 0; k < 4; k++) await call("POST", "/reports", one.token, { kind: "set", id, reason: "spam" });
    expect((await call("GET", `/sets/${id}`)).status).toBe(200);
    for (let k = 0; k < 2; k++) await call("POST", "/reports", (await person()).token, { kind: "set", id, reason: "spam" });
    expect((await call("GET", `/sets/${id}`)).status).toBe(404);
    expect((await call("GET", "/admin/reports", maker.token)).status).toBe(403);
    expect((await call("GET", "/admin/reports", ADMIN)).body[0].reports).toBe(3);
    await call("POST", "/admin/moderate", ADMIN, { action: "restore", id });
    expect((await call("GET", `/sets/${id}`)).status).toBe(200);
  });
  it("tells the front page what's hot and who's winning", async () => {
    const of = async () => (await call("GET", "/sets")).body.feed.find((x: any) => x.id === "dogs");
    expect(await of()).toMatchObject({ plays: 0, heat: 0, count: 16 });
    for (const winner of [2, 2, 5]) {
      const { token } = await person();
      // Playing the same game again doesn't make a set any hotter.
      for (let k = 0; k < 2; k++) await call("POST", "/results", token, { set: "dogs", game: "last", deal: [0, 1, 2, 3, 4, 5, 6, 7, 8], outcome: [[winner, 1]] });
    }
    const dogs = await of();
    expect(dogs).toMatchObject({ plays: 3, heat: 3, top: { share: 67 } });
    expect((await call("GET", "/sets/dogs")).body).toMatchObject({ plays: 3, top: { name: dogs.top.name } });
  });
  it("blocks people, stops strangers deleting sets, and erases everything on request", async () => {
    const [maker, other] = [await person(), await person()];
    const [id, second] = [await make(maker.token), await make(maker.token)];
    const sees = async () => (await call("GET", "/sets", other.token)).body.sets.some((s: any) => s.id === id);
    expect(await sees()).toBe(true);
    await call("POST", "/blocks", other.token, { id: maker.user.id });
    expect(await sees()).toBe(false);
    expect((await call("DELETE", `/sets/${id}`, other.token)).status).toBe(404);
    const photo = async (s: string) => (await call("GET", `/sets/${s}`)).body.pics[0].src as string;
    const [gone, kept] = [await photo(id), await photo(second)];
    const seen = async (src: string) => (await env.PICTURES.get(src.slice(3))) !== null;
    const played = (await call("POST", "/results", other.token, { set: id, game: "knockout", deal: DEAL, outcome: [[0, 1]] })).body.id;
    expect((await call("DELETE", `/sets/${id}`, maker.token)).status).toBe(200);
    expect([await seen(gone), await seen(kept)]).toEqual([false, true]);
    expect((await call("GET", `/results/${played}`)).status).toBe(404);
    expect((await call("DELETE", "/me", maker.token)).status).toBe(200);
    expect(await seen(kept)).toBe(false);
    expect((await call("GET", `/sets/${second}`)).status).toBe(404);
    expect((await call("GET", "/me", maker.token)).status).toBe(401);
  });
  it("renders pages for people, link previews and the app's own navigation", async () => {
    const { token, user } = await person();
    const id = await make(token, { title: "</script><b>$& & co" });
    const get = (path: string) => exports.default.fetch(`https://x${path}`, { redirect: "manual", headers: { authorization: `Bearer ${token}` } });
    const html = await (await get(`/set/${id}`)).text();
    expect(html).toContain("<title>&#60;/script&#62;&#60;b&#62;$&#38; &#38; co | Tierdrop</title>");
    expect(html).not.toContain("</script><b>");
    const r = (await call("POST", "/results", token, { set: "cars", game: "last", deal: [0, 1, 2, 3, 4, 5, 6, 7, 8], outcome: [[3, 1]] })).body;
    const page = (await (await get(`/_page/set/cars/last?vs=${r.id}`)).json()) as any;
    expect(page).toMatchObject({ path: `/set/cars/last?vs=${r.id}`, view: { kind: "set", game: "last", vs: { id: r.id, userId: user.id } } });
    for (const path of ["/", "/create", "/me", "/privacy", "/terms", "/set/women", "/set/dogs/mini", `/r/${r.id}`, "/t/BCDFG"]) expect((await get(path)).status, path).toBe(200);
    for (const path of ["/nope", "/set/nope", "/set/women/nope", "/r/nope", "/r/nope/card", "/i/nope", "/ads.txt"]) expect((await get(path)).status, path).toBe(404);
    expect((await get("/l/old")).headers.get("location")).toBe("/");
    const plain = (host: string) => exports.default.fetch(`http://${host}/create?a=1`, { redirect: "manual" });
    expect((await plain("tierdrop.test")).headers.get("location")).toBe("https://tierdrop.test/create?a=1");
    expect((await plain("10.0.2.2:3000")).status).toBe(200);
    expect((await get("/tug/BCDFG/qr")).headers.get("content-type")).toBe("image/png");
  });
});

describe("games", () => {
  it("knows how each one can end", () => {
    expect(fits("team", 20, [...Array(15).keys()], [[0, 5], [1, 5], [2, 5]])).toBe(true);
    expect(fits("team", 20, [...Array(15).keys()], [[0, 5], [1, 5], [2, 5], [3, 1]])).toBe(false);
    expect(fits("king", 4, DEAL, [[0, 2], [1, 1], [0, 1]])).toBe(true);
    expect(fits("fmk", 6, [0, 1, 2], [[0, 0], [1, 2], [2, 1]])).toBe(false);
    expect(fits("mini", 6, [0, 1, 2], [[0, 0], [1, 0], [2, 4]])).toBe(true);
    expect(fits("rank", 6, [0, 1], [[5, 1]])).toBe(false);
  });
  it("compares two people", () => {
    expect(alike("rank", [[0, 1], [1, 2], [2, 3]], [[2, 1], [1, 2], [0, 3]])).toBe(0);
    expect(alike("rank", [[0, 1], [1, 2], [2, 3]], [[0, 1], [1, 2], [2, 3]])).toBe(100);
    expect(alike("fmk", [[0, 0], [1, 1], [2, 2]], [[0, 0], [2, 1], [1, 2]])).toBe(33);
    expect(alike("team", [[0, 5], [1, 5]], [[0, 5], [3, 1]])).toBe(50);
  });
});

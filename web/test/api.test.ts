import { DUELS } from "../content/duels.ts";
import { PEOPLE } from "../content/people.ts";
import { about } from "../lib/about.ts";
import { pair } from "../worker/duels.ts";
import { env, exports } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { GAMES, alike, askFrom, fits } from "../lib/games";
import { type Round, best, cleanMix, nextDeal, sizeOf, surprise, together } from "../lib/mix";
import { slugOf } from "../lib/names";
import { OURS } from "../lib/ours";
import { WHO, rivals } from "../lib/people";
import site from "../worker/index";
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
  return { title: "Test set", public: true, mix: ["smash", "knockout"], items: ["A", "B", "C", ""].map((name, k) => ({ name, shots: k ? [{ id: ids[k] }] : [{ id: ids[0], wide: true }, { id: ids[4] }] })), ...over };
}
const make = async (token: string, over = {}) => (await call("POST", "/sets", token, await draft(token, over))).body.id as string;
const DEAL = [2, 0, 1, 3];
/** A mix of one game, which is enough for most tests. */
const one = (set: string, game: string, deal: number[], outcome: number[][]) => ({ set, rounds: [{ game, deal, outcome }] });

describe("api", () => {
  it("keeps the browser token out of the response body", async () => {
    const res = await call("POST", "/session", "", {}, { "x-zuzupick-app": "" });
    expect(res.body.token).toBeUndefined();
    expect(res.headers.get("set-cookie")).toMatch(/HttpOnly/i);
  });
  it("takes photos that were made small first, and serves them back", async () => {
    const { token } = await person();
    for (const bad of [new Uint8Array([60, 115, 118, 103]), jpeg(1401, 900), webp(900, 1500), new Uint8Array(500)]) expect((await send(token, bad)).status).toBe(400);
    expect((await send(token, new Uint8Array([...jpeg(900, 1200), ...new Uint8Array(1_600_000)]))).status).toBe(413);
    for (const [b, type] of [[jpeg(1200, 900), "image/jpeg"], [webp(900, 1200), "image/webp"]] as const) {
      const ok = await send(token, b);
      expect(ok.status).toBe(201);
      const back = await exports.default.fetch(`https://x/i/${ok.body.id}`);
      expect([back.status, back.headers.get("content-type"), (await back.arrayBuffer()).byteLength]).toEqual([200, type, 64]);
    }
  });
  it("keeps GIFs and moving WebPs as they are, except for where they were taken", async () => {
    const { token } = await person();
    const text = (s: string) => [...s].map((c) => c.charCodeAt(0));
    const gif = (size: number, w = 480) => { const b = new Uint8Array(size); b.set(text("GIF89a")); new DataView(b.buffer).setUint16(6, w, true); new DataView(b.buffer).setUint16(8, 270, true); return b; };
    const back = async (id: string) => { const r = await exports.default.fetch(`https://x/i/${id}`); return [r.headers.get("content-type"), new Uint8Array(await r.arrayBuffer())] as const; };
    const big = await send(token, gif(3_000_000));
    expect(big.status).toBe(201);
    const [type, bytes] = await back(big.body.id);
    expect([type, bytes.length]).toEqual(["image/gif", 3_000_000]);
    expect([(await send(token, gif(8_100_000))).status, (await send(token, gif(500, 1500))).status]).toEqual([413, 400]);
    const part = (name: string, data: number[]) => [...text(name), data.length, 0, 0, 0, ...data];
    const body = [...part("VP8X", [2 | 8, 0, 0, 0, 99, 0, 0, 99, 0, 0]), ...part("ANIM", [0, 0, 0, 0, 0, 0]), ...part("EXIF", text("50.1 N 4.3 E!")), 0, ...part("ANMF", [1, 2, 3, 4])];
    const [kind, clean] = await back((await send(token, new Uint8Array([...text("RIFF"), body.length + 4, 0, 0, 0, ...text("WEBP"), ...body]))).body.id);
    const said = String.fromCharCode(...clean);
    expect([kind, said.includes("50.1 N"), said.includes("ANMF"), clean[20], clean[4]]).toEqual(["image/webp", false, true, 2, clean.length - 8]);
  });
  it("tells Google whose ads these are, and everyone else what ads do", async () => {
    const get = async (path: string) => (await exports.default.fetch(`https://x${path}`)).text();
    expect(await get("/ads.txt")).toBe("google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n");
    const home = await get("/");
    expect([home.includes('<meta name="google-adsense-account" content="ca-pub-1234567890123456" />'), home.includes('data-ad-slot="1234567890"')]).toEqual([true, true]);
    expect((await get("/privacy")).includes("AdSense on the website")).toBe(true);
    // The first page of a game has none.
    expect((await get("/set/women/play")).includes("data-ad-slot")).toBe(false);
  });
  it("sends old links to the new address, but leaves the app where it is", async () => {
    const get = async (url: string) => { const res = await site.fetch(new Request(url), { ...env, MAIN_HOST: "new.example" }, { waitUntil() {}, passThroughOnException() {} } as any); return [res.status, res.headers.get("location")]; };
    expect(await get("https://old.example/set/cars?a=1")).toEqual([301, "https://new.example/set/cars?a=1"]);
    expect((await get("https://old.example/api/sets"))[0]).not.toBe(301);
    expect((await get("https://new.example/set/cars"))[0]).toBe(200);
  });
  it("counts one vote each in one against one, and lets people change their mind", async () => {
    const [x, y, z] = [await person(), await person(), await person()];
    const vote = async (p: { token: string }, pick: string, a = "zendaya", b = "margot-robbie") => (await call("POST", "/duels", p.token, { a, b, pick })).body;
    expect(await vote(x, "zendaya")).toEqual({ a: 0, b: 1, mine: 1 });
    expect(await vote(x, "zendaya")).toEqual({ a: 0, b: 1, mine: 1 });
    // The same pair, asked the other way around.
    expect(await vote(y, "margot-robbie", "margot-robbie", "zendaya")).toEqual({ a: 1, b: 1, mine: 0 });
    expect(await vote(x, "margot-robbie")).toEqual({ a: 2, b: 0, mine: 0 });
    await vote(z, "zendaya");
    expect((await call("POST", "/duels", x.token, { a: "zendaya", b: "pizza", pick: "pizza" })).status).toBe(400);
    expect((await call("POST", "/duels", x.token, { a: "zendaya", b: "margot-robbie", pick: "rihanna" })).status).toBe(400);
    const page = async (path: string) => (await exports.default.fetch(`https://x/_page${path}`)).json() as Promise<any>;
    const duel = await page("/vs/zendaya-vs-margot-robbie");
    expect([duel.path, duel.view.votes, duel.view.facts[0]]).toEqual(["/vs/margot-robbie-vs-zendaya", { a: 2, b: 1, mine: null }, { label: "Wins one on one", pct: [67, 33] }]);
    const who = (await page("/who/zendaya")).view;
    expect([who.votes, who.duels[0].face.name, who.duels[0].won]).toEqual([3, "Margot Robbie", 33]);
    // Too few votes for search engines.
    const [html, map] = await Promise.all(["/vs/margot-robbie-vs-zendaya", "/sitemap.xml"].map(async (p) => (await exports.default.fetch(`https://x${p}`)).text()));
    expect([html.includes('content="noindex"'), map.includes("/vs/"), map.includes("/set/women")]).toEqual([true, false, true]);
    await env.DB.prepare("update duels set n = 30").run();
    const [html2, map2] = await Promise.all(["/vs/margot-robbie-vs-zendaya", "/sitemap.xml"].map(async (p) => (await exports.default.fetch(`https://x${p}`)).text()));
    expect([html2.includes('content="noindex"'), html2.includes('rel="canonical" href="https://x/vs/margot-robbie-vs-zendaya"'), map2.includes("/vs/margot-robbie-vs-zendaya"), map2.includes("/who/zendaya")]).toEqual([false, true, true, true]);
    expect((await exports.default.fetch("https://x/vs/zendaya-vs-pizza")).status).toBe(404);
  });
  it("counts votes by day, and example pages neither count nor get found", async () => {
    const days = async () => (await env.DB.prepare("select sum(a_wins) as won, sum(n) as n, count(*) as days from duel_days where a = 'jennie' and b = 'lisa'").first()) as any;
    const [x, y] = [await person(), await person()];
    const vote = (p: { token: string }, pick: string) => call("POST", "/duels", p.token, { a: "jennie", b: "lisa", pick });
    await vote(x, "jennie"); await vote(y, "jennie"); await vote(x, "jennie");
    expect(await days()).toEqual({ won: 2, n: 2, days: 1 });
    // Changing your mind on another day changes the day you voted on.
    await env.DB.batch([env.DB.prepare("update duel_days set day = day - 2 where a = 'jennie'"), env.DB.prepare("update duel_votes set day = day - 2 where a = 'jennie'")]);
    await vote(x, "lisa");
    expect(await days()).toEqual({ won: 1, n: 2, days: 1 });
    const get = async (path: string) => (await exports.default.fetch(`https://x${path}`)).text();
    for (const path of ["/who/jennie", "/vs/jennie-vs-lisa"]) {
      const [real, demo] = await Promise.all([get(path), get(`${path}?demo=1`)]);
      expect([real.includes("Example numbers"), demo.includes("Example numbers"), demo.includes('content="noindex"')]).toEqual([false, true, true]);
    }
    expect(await days()).toEqual({ won: 1, n: 2, days: 1 });
  });
  it("only writes about people who are here, and only links to pages there are", () => {
    for (const slug of Object.keys(PEOPLE)) expect(WHO.has(slug), slug).toBe(true);
    for (const key of Object.keys(DUELS)) { const [a, b] = key.split("-vs-"); expect(pair(a, b)?.map((w) => w.slug).join("-vs-"), key).toBe(key); }
    for (const { text } of [...Object.values(PEOPLE), ...Object.values(DUELS)]) for (const [, kind, id] of text.matchAll(/\]\(\/(who|vs)\/([a-z0-9-]+)\)/g)) expect(kind === "who" ? WHO.has(id) : !!pair(...(id.split("-vs-") as [string, string])), id).toBe(true);
    // Whoever is alive has an age that makes sense.
    for (const w of WHO.values()) for (const { label, value } of about(w, Date.now()).rows) if (label === "Age") expect(Number(value) > 17 && Number(value) < 90, `${w.name} ${value}`).toBe(true);
  });
  it("has a page of its own for everyone, and enough to face", () => {
    const names = new Set(OURS.flatMap((s) => s.pics.map((p) => p.name)));
    expect(WHO.size).toBe(names.size);
    for (const n of names) expect(WHO.get(slugOf(n))?.name).toBe(n);
    for (const w of WHO.values()) { expect(w.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/); expect(w.slug).not.toContain("-vs-"); expect(rivals(w).length).toBeGreaterThan(8); expect(rivals(w)).not.toContain(w); }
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
    const go = async (token: string, first: number) => (await call("POST", "/results", token, one(id, "knockout", DEAL, [[first, 1], [(first + 1) % 4, 2]]))).body;
    const [a, b, c] = [await person(), await person(), await person()];
    expect((await go(a.token, 0)).rounds[0].crowd).toEqual([null, null]);
    // Trying again doesn't count.
    for (let k = 0; k < 4; k++) expect((await go(a.token, 1)).share).toBeNull();
    await go(b.token, 0);
    expect(await go(c.token, 1)).toMatchObject({ best: 1, share: 33, rounds: [{ crowd: [33, null] }] });
    expect((await go(a.token, 0)).rounds[0].crowd).toEqual([67, null]);
    expect((await call("GET", `/sets/${id}`)).body.plays).toBe(3);
    for (const outcome of [[], [[9, 1]], [[0, 0]], [[0, 1], [0, 2]]]) expect((await call("POST", "/results", a.token, one(id, "knockout", DEAL, outcome))).status).toBe(400);
    expect((await call("POST", "/results", a.token, one("nope", "knockout", DEAL, [[0, 1]]))).status).toBe(404);
    // Ours count too. What everyone did with whoever they got.
    let last: any;
    for (const [p, said] of [[a, [0, 1, 1]], [b, [0, 1, 1]], [c, [1, 0, 1]]] as const) last = await call("POST", "/results", p.token, one("women", "smash", [0, 1, 2], said.map((v, k) => [k, v])));
    expect(last.body.rounds[0].crowd).toEqual([33, 33, 100]);
    expect((await call("GET", `/results/${last.body.id}`)).body).toMatchObject({ rounds: [{ game: "smash", deal: [0, 1, 2] }], set: { id: "women" } });
  });
  it("plays a set with the games its maker chose, and keeps the whole mix as one result", async () => {
    const { token } = await person();
    for (const mix of [[], ["nope"], ["team", "mini"], undefined]) expect((await call("POST", "/sets", token, await draft(token, { mix }))).status).toBe(400);
    const id = await make(token, { mix: ["king", "team", "smash", "king", "knockout"] });
    // Four photos aren't enough for a $15 team, and nothing comes twice.
    expect((await call("GET", `/sets/${id}`)).body.mix).toEqual(["king", "smash", "knockout"]);
    const rounds = [{ game: "king", deal: DEAL, outcome: [[1, 3]] }, { game: "smash", deal: [0, 1, 2], outcome: [[0, 0], [1, 1], [2, 0]] }, { game: "knockout", deal: DEAL, outcome: [[2, 1], [1, 2]] }];
    const res = await call("POST", "/results", token, { set: id, rounds });
    expect(res.body).toMatchObject({ best: 2, share: null, rounds });
    expect((await call("GET", "/me", token)).body.results[0]).toMatchObject({ id: res.body.id, set: "Test set", top: { name: "C" } });
    for (const bad of [[], [rounds[0], rounds[0]], [{ ...rounds[0], deal: [0, 9] }], [null]]) expect((await call("POST", "/results", token, { set: id, rounds: bad })).status).toBe(400);
    // From before there were mixes.
    await env.DB.prepare("update sets set mix = null where id = ?").bind(id).run();
    await env.DB.prepare("insert into results (id, set_id, game, user_id, deal, outcome, first, created_at) select 'oldone', set_id, 'knockout', user_id, '[0,1,2,3]', '[[3,1],[0,2]]', 0, 0 from results where id = ?").bind(res.body.id).run();
    expect((await call("GET", `/sets/${id}`)).body.mix).toEqual(["smash", "knockout"]);
    // A game that's gone now: the rest still shows, and nobody can send it in anymore.
    const gone = { game: "fmk", deal: [0, 1, 2], outcome: [[0, 0], [1, 1], [2, 2]] };
    for (const [name, all] of [["gone1", [gone, rounds[2]]], ["gone2", [gone]]] as const) await env.DB.prepare("insert into results (id, set_id, game, user_id, deal, outcome, first, created_at) select ?, set_id, 'mix', user_id, '[]', ?, 0, 0 from results where id = ?").bind(name, JSON.stringify(all), res.body.id).run();
    expect((await call("GET", "/results/gone1")).body).toMatchObject({ best: 2, rounds: [{ game: "knockout" }] });
    expect((await call("GET", "/results/gone2")).status).toBe(404);
    expect((await call("GET", "/me", token)).body.results.map((r: any) => r.id)).not.toContain("gone2");
    expect((await call("POST", "/results", token, { set: id, rounds: [gone] })).status).toBe(400);
    await env.DB.prepare("update sets set mix = '[\"fmk\"]' where id = ?").bind(id).run();
    expect((await call("GET", `/sets/${id}`)).body.mix).toEqual(["smash", "knockout"]);
    expect((await call("GET", "/results/oldone")).body).toMatchObject({ best: 3, rounds: [{ game: "knockout", deal: [0, 1, 2, 3] }] });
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
      // Playing it again doesn't make a set any hotter.
      for (let k = 0; k < 2; k++) await call("POST", "/results", token, one("dogs", "last", [0, 1, 2, 3, 4, 5, 6, 7, 8], [[winner, 1]]));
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
    const played = (await call("POST", "/results", other.token, one(id, "knockout", DEAL, [[0, 1]]))).body.id;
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
    expect(html).toContain("<title>&#60;/script&#62;&#60;b&#62;$&#38; &#38; co | ZuzuPick</title>");
    expect(html).not.toContain("</script><b>");
    const r = (await call("POST", "/results", token, one("cars", "last", [0, 1, 2, 3, 4, 5, 6, 7, 8], [[3, 1]]))).body;
    const page = (await (await get(`/_page/set/cars/play?vs=${r.id}`)).json()) as any;
    expect(page).toMatchObject({ path: `/set/cars/play?vs=${r.id}`, view: { kind: "set", play: true, vs: { id: r.id, userId: user.id } } });
    for (const path of ["/", "/create", "/me", "/privacy", "/terms", "/set/women", "/set/dogs/play", `/r/${r.id}`, "/t/BCDFG"]) expect((await get(path)).status, path).toBe(200);
    for (const path of ["/nope", "/set/nope", "/set/women/nope", "/r/nope", "/r/nope/card", "/i/nope"]) expect((await get(path)).status, path).toBe(404);
    expect((await get("/l/old")).headers.get("location")).toBe("/");
    const plain = (host: string) => exports.default.fetch(`http://${host}/create?a=1`, { redirect: "manual" });
    expect((await plain("zuzupick.test")).headers.get("location")).toBe("https://zuzupick.test/create?a=1");
    expect((await plain("10.0.2.2:3000")).status).toBe(200);
    expect((await get("/tug/BCDFG/qr")).headers.get("content-type")).toBe("image/png");
  });
});

describe("games", () => {
  it("knows how each one can end", () => {
    expect(fits("team", 20, [...Array(15).keys()], [[0, 5], [1, 5], [2, 5]])).toBe(true);
    expect(fits("team", 20, [...Array(15).keys()], [[0, 5], [1, 5], [2, 5], [3, 1]])).toBe(false);
    expect(fits("king", 4, DEAL, [[0, 2], [1, 1], [0, 1]])).toBe(true);
    expect(fits("mini", 6, [0, 1, 2], [[0, 0], [1, 0], [2, 4]])).toBe(true);
    expect(fits("rank", 6, [0, 1], [[5, 1]])).toBe(false);
  });
  it("compares two people", () => {
    expect(alike("rank", [[0, 1], [1, 2], [2, 3]], [[2, 1], [1, 2], [0, 3]])).toBe(0);
    expect(alike("rank", [[0, 1], [1, 2], [2, 3]], [[0, 1], [1, 2], [2, 3]])).toBe(100);
    expect(alike("wheel", [[0, 0], [1, 1], [2, 2]], [[0, 0], [2, 1], [1, 2]])).toBe(33);
    expect(alike("team", [[0, 5], [1, 5]], [[0, 5], [3, 1]])).toBe(50);
  });
  it("deals new faces every round, and the favourites in the last one", () => {
    const n = 20;
    const first = nextDeal("smash", n, [], 3);
    const rounds: Round[] = [{ game: "smash", deal: first, outcome: first.map((k, at) => [k, at ? 1 : 0]) }];
    const second = nextDeal("mini", n, rounds, 3);
    expect(second.some((k) => first.includes(k))).toBe(false);
    rounds.push({ game: "mini", deal: second, outcome: second.map((k, at) => [k, at < 4 ? 0 : 4]) });
    expect(second).toHaveLength(5);
    const last = nextDeal("knockout", n, rounds, 3);
    expect(last).toHaveLength(4);
    expect(last.every((k) => k === first[0] || second.slice(0, 4).includes(k))).toBe(true);
    expect(first.slice(1).some((k) => last.includes(k))).toBe(false);
    // Quick: no round of a mix takes more than a handful of decisions, and whatever the number of photos, every game gets a deal it can be played and saved with.
    for (const g of GAMES) for (let n = g.min; n <= 64; n++) for (const alone of [true, false]) {
      const size = sizeOf(g.id, n, alone);
      expect(size <= n && size >= 4, `${g.id} ${n}`).toBe(true);
    }
  });
  it("ends the quick games the way they're played", () => {
    // The app works out the same number for these, in GamesTest.kt.
    expect(askFrom(["/b.webp", "/a.webp", "/c.webp", "/d.webp"].map((src) => ({ src })))).toBe(3);
    expect(fits("smash", 6, DEAL, DEAL.map((k, at) => [k, at % 2]))).toBe(true);
    expect(fits("smash", 6, DEAL, [[0, 2]])).toBe(false);
    expect(fits("save", 6, DEAL, [[0, 0]]) && !fits("save", 6, DEAL, [[0, 1]])).toBe(true);
    expect(fits("likely", 6, DEAL, [[0, 9]]) && fits("wheel", 6, DEAL, [[0, 0], [1, 1], [2, 2]])).toBe(true);
    expect(alike("smash", [[0, 0], [1, 1]], [[0, 0], [1, 0]])).toBe(50);
    // Several stay, so whoever did best before wins. Whoever had to leave can't.
    const swiped: Round = { game: "smash", deal: DEAL, outcome: [[2, 0], [0, 1], [1, 0], [3, 0]] };
    expect(best([swiped, { game: "last", deal: DEAL, outcome: [[0, 1], [1, 1], [2, 2], [3, 2]] }])).toBe(1);
  });
  it("finds the winner of a mix, and how alike two of them are", () => {
    const tiers: Round = { game: "mini", deal: [0, 1, 2, 3, 4], outcome: [[0, 0], [1, 0], [2, 4]] };
    const ko: Round = { game: "knockout", deal: DEAL, outcome: [[1, 1], [0, 2]] };
    expect([best([tiers, ko]), best([ko, tiers]), best([tiers])]).toEqual([1, 1, 0]);
    expect(together([tiers, ko], [tiers, { ...ko, outcome: [[0, 1], [1, 2]] }])).toBeGreaterThanOrEqual(50);
    expect(together([tiers, ko], [tiers, ko])).toBe(100);
    for (const n of [4, 5, 9, 10, 64]) { const mix = surprise(n); expect(cleanMix(mix, n)).toEqual(mix); expect(mix.length).toBeGreaterThan(1); }
  });
});

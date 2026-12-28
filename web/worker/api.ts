import { createHash, timingSafeEqual } from "node:crypto";
import { Hono, type Context } from "hono";
import { MOST_BYTES } from "../lib/moving.ts";
import { bodyLimit } from "hono/body-limit";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { OURS, ourSet } from "../lib/ours.ts";
import { vote } from "./duels.ts";
import { throttle } from "./limit.ts";
import * as store from "./store.ts";
import { Oops } from "./store.ts";

type Bindings = { Bindings: Env };
type Ctx = Context<Bindings>;
const COOKIE = "td";
export const app = new Hono<Bindings>().basePath("/api");

/** Who is asking. Cloudflare sets this itself, so it can't be made up. */
export const ipOf = (h: Headers) => h.get("cf-connecting-ip") ?? "local";

const token = (c: Ctx) => c.req.header("authorization")?.replace(/^Bearer /i, "") ?? getCookie(c, COOKIE);
export const viewer = (c: Ctx) => store.userByToken(token(c));
async function need(c: Ctx) {
  const user = await viewer(c);
  if (!user) throw new Oops(401, "Start a session first.");
  return user;
}
const json = async (c: Ctx): Promise<any> => {
  // Browsers can't send this type across sites without asking, which rules out forged posts.
  if (!c.req.header("content-type")?.startsWith("application/json")) throw new Oops(400, "Send JSON.");
  return c.req.json().catch(() => {
    throw new Oops(400, "That isn't valid JSON.");
  });
};

app.onError((e, c) => {
  if (e instanceof Oops) return c.json({ error: e.message }, e.status);
  console.error(e);
  return c.json({ error: "Something broke on our side. Try again." }, 500);
});
const tooBig = (c: any) => c.json({ error: "That's too big." }, 413);
const [small, large] = [bodyLimit({ maxSize: 1_500_000, onError: tooBig }), bodyLimit({ maxSize: MOST_BYTES, onError: tooBig })];
// Only pictures that move may be big. Which ones do is checked when they're here.
app.use((c, next) => (c.req.path.endsWith("/images") ? large : small)(c, next));

app.post("/session", async (c) => {
  const known = await viewer(c);
  if (known) return c.json({ user: known });
  await throttle(c.env, ipOf(c.req.raw.headers), "session", 60, 3_600_000);
  const made = await store.createUser();
  const secure = c.req.url.startsWith("https:");
  setCookie(c, COOKIE, made.token, { httpOnly: true, sameSite: "Lax", secure, path: "/", maxAge: 34_000_000 });
  // The app keeps the token itself; browsers use the cookie and never see it in script.
  // The app was called Tierdrop at first.
  return c.json(c.req.header("x-zuzupick-app") || c.req.header("x-tierdrop-app") ? made : { user: made.user });
});
app.get("/me", async (c) => {
  const user = await need(c);
  const [sets, results] = await Promise.all([store.listSets(user, true), store.myResults(user)]);
  return c.json({ user, sets, results });
});
app.patch("/me", async (c) => c.json({ user: await store.renameUser(await need(c), (await json(c)).name) }));
app.delete("/me", async (c) => {
  await store.deleteUser((await need(c)).id);
  deleteCookie(c, COOKIE, { path: "/" });
  return c.json({ ok: true });
});

/** Our own sets come complete, so the app can play them right away. `feed` is the front page, `sets` is that without ours. */
app.get("/sets", async (c) => {
  const feed = await store.feed(await viewer(c));
  return c.json({ ours: OURS.map((s) => ourSet(s.id)), sets: feed.filter((s) => s.author), feed });
});
app.post("/sets", async (c) => c.json({ id: await store.createSet(await need(c), await json(c)) }, 201));
app.get("/sets/:id", async (c) => {
  const set = await store.getSet(c.req.param("id"), await viewer(c));
  if (!set) throw new Oops(404, "This set is gone.");
  return c.json(await store.withNumbers(set));
});
app.delete("/sets/:id", async (c) => {
  await store.deleteSet(await need(c), c.req.param("id"));
  return c.json({ ok: true });
});

app.post("/images", async (c) => {
  if (!c.req.header("content-type")?.startsWith("image/")) throw new Oops(400, "Send a photo.");
  return c.json({ id: await store.addImage(await need(c), new Uint8Array(await c.req.arrayBuffer())) }, 201);
});

/** Answers with the result as others will see it, crowd included. */
app.post("/results", async (c) => c.json(await store.getResult(await store.addResult(await need(c), await json(c))), 201));
app.get("/results/:id", async (c) => {
  const result = await store.getResult(c.req.param("id"));
  if (!result) throw new Oops(404, "This result is gone.");
  return c.json(result);
});

/** A vote in one against one. Answers with how it stands now. */
app.post("/duels", async (c) => {
  await throttle(c.env, ipOf(c.req.raw.headers), "vote", 190, 600_000);
  return c.json(await vote(await need(c), await json(c)));
});

app.post("/reports", async (c) => {
  await store.report(await need(c), await json(c));
  return c.json({ ok: true });
});
app.post("/blocks", async (c) => {
  await store.block(await need(c), await json(c));
  return c.json({ ok: true });
});

function admin(c: Ctx) {
  const digest = (x: string) => createHash("sha256").update(x).digest();
  const want = c.env.ADMIN_TOKEN ?? "";
  // Comparing digests takes the same time whatever was sent.
  if (want.length < 16 || !timingSafeEqual(digest(want), digest(token(c) ?? ""))) throw new Oops(403, "No.");
}
app.get("/admin/reports", async (c) => {
  admin(c);
  return c.json(await store.openReports());
});
app.post("/admin/moderate", async (c) => {
  admin(c);
  await store.moderate(await json(c));
  return c.json({ ok: true });
});

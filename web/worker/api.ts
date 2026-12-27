import { createHash, timingSafeEqual } from "node:crypto";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { suggest } from "../lib/suggest.ts";
import { logosFor } from "./logos.ts";
import * as party from "./room.ts";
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
// A 480 by 480 sticker can't be bigger than this.
app.use(bodyLimit({ maxSize: 1_000_000, onError: tooBig }));

app.post("/session", async (c) => {
  const known = await viewer(c);
  if (known) return c.json({ user: known });
  await party.throttleSessions(c.env, ipOf(c.req.raw.headers));
  const made = await store.createUser();
  const secure = c.req.url.startsWith("https:");
  setCookie(c, COOKIE, made.token, { httpOnly: true, sameSite: "Lax", secure, path: "/", maxAge: 34_000_000 });
  // The app keeps the token itself; browsers use the cookie and never see it in script.
  return c.json(c.req.header("x-tierdrop-app") ? made : { user: made.user });
});
app.get("/me", async (c) => {
  const user = await need(c);
  const [{ lists }, plays] = await Promise.all([store.listLists({ viewer: user, mine: true }), store.myPlays(user)]);
  return c.json({ user, lists, plays });
});
app.patch("/me", async (c) => c.json({ user: await store.renameUser(await need(c), (await json(c)).name) }));
app.delete("/me", async (c) => {
  await store.deleteUser((await need(c)).id);
  deleteCookie(c, COOKIE, { path: "/" });
  return c.json({ ok: true });
});

app.get("/lists", async (c) =>
  c.json(await store.listLists({ sort: c.req.query("sort"), search: c.req.query("q"), page: Number(c.req.query("page")), viewer: await viewer(c) })),
);
app.post("/lists", async (c) => c.json({ id: await store.createList(await need(c), await json(c)) }, 201));
app.get("/lists/:id", async (c) => {
  const list = await store.getList(c.req.param("id"), await viewer(c));
  if (!list) throw new Oops(404, "This list is gone.");
  return c.json(list);
});
app.delete("/lists/:id", async (c) => {
  await store.deleteList(await need(c), c.req.param("id"));
  return c.json({ ok: true });
});

app.get("/daily", async (c) => c.json({ daily: await store.getDaily(await viewer(c)) }));
app.post("/emoji", async (c) => {
  const { names, used: taken, all } = await json(c);
  if (!Array.isArray(names) || names.length > 100) throw new Oops(400, "Send up to 100 names.");
  // The same picture twice would make two items look alike, so each is given out once. `used` holds the ones already on the list.
  const used = new Set<unknown>(Array.isArray(taken) ? taken.slice(0, 100) : []);
  return c.json({ emoji: names.map((x) => {
    const e = typeof x === "string" ? suggest(x.slice(0, 60)) : null;
    if (!e || used.has(e)) return null;
    used.add(e);
    return e;
  }), logos: logosFor([...new Set((Array.isArray(all) ? all.slice(0, 100) : names).filter((x: unknown) => typeof x === "string").map((x: string) => x.slice(0, 60)))]) });
});

app.post("/images", async (c) => {
  if (!c.req.header("content-type")?.startsWith("image/")) throw new Oops(400, "Send a picture.");
  return c.json({ id: await store.addImage(await need(c), new Uint8Array(await c.req.arrayBuffer())) }, 201);
});

app.post("/plays", async (c) => c.json({ id: await store.addPlay(await need(c), await json(c)) }, 201));
app.get("/plays/:id", async (c) => {
  const result = await store.getResult(c.req.param("id"));
  if (!result) throw new Oops(404, "This result is gone.");
  return c.json(result);
});

const room = (c: Ctx) => [c.env, ipOf(c.req.raw.headers), c.req.param("code")!] as const;
app.post("/parties", async (c) => c.json({ code: await party.createParty(c.env, await need(c), await json(c)) }, 201));
app.get("/parties/:code", async (c) => c.json(await party.getParty(...room(c), await viewer(c))));
for (const [path, act] of [["join", party.joinParty], ["answer", party.answerParty], ["host", party.hostParty]] as const)
  app.post(`/parties/:code/${path}`, async (c) => c.json(await act(...room(c), await need(c), await json(c))));
app.post("/parties/:code/leave", async (c) => {
  await party.leaveParty(c.env, c.req.param("code"), await need(c));
  return c.json({ ok: true });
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

import { timingSafeEqual } from "node:crypto";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { logosFor } from "@/lib/logos";
import * as party from "@/lib/party";
import * as store from "@/lib/store";
import { Oops } from "@/lib/store";
import { suggest } from "@/lib/suggest";

const COOKIE = "td";
const app = new Hono().basePath("/api");

const token = (c: Context) => c.req.header("authorization")?.replace(/^Bearer /i, "") ?? getCookie(c, COOKIE);
const viewer = (c: Context) => store.userByToken(token(c));
async function need(c: Context) {
  const user = await viewer(c);
  if (!user) throw new Oops(401, "Start a session first.");
  return user;
}
const json = async (c: Context): Promise<any> => {
  // Browsers can't send this type across sites without asking, which rules out forged posts.
  if (!c.req.header("content-type")?.startsWith("application/json")) throw new Oops(400, "Send JSON.");
  return c.req.json().catch(() => {
    throw new Oops(400, "That isn't valid JSON.");
  });
};

const starts = new Map<string, number[]>();
function throttle(ip: string) {
  const now = Date.now();
  if (starts.size > 10_000) starts.clear();
  const recent = (starts.get(ip) ?? []).filter((t) => now - t < 3_600_000);
  if (recent.length >= 60) throw new Oops(429, "Too many new players from here. Try again in an hour.");
  starts.set(ip, [...recent, now]);
}

app.onError((e, c) => {
  if (e instanceof Oops) return c.json({ error: e.message }, e.status);
  console.error(e);
  return c.json({ error: "Something broke on our side. Try again." }, 500);
});
const tooBig = (c: any) => c.json({ error: "That's too big." }, 413);
const [small, large] = [bodyLimit({ maxSize: 512 * 1024, onError: tooBig }), bodyLimit({ maxSize: 4_000_000, onError: tooBig })];
app.use((c, next) => (c.req.path.endsWith("/images") ? large : small)(c, next));

app.post("/session", async (c) => {
  const known = await viewer(c);
  if (known) return c.json({ user: known });
  throttle(c.req.header("x-forwarded-for")?.split(",")[0].trim() ?? "local");
  const made = await store.createUser();
  const secure = process.env.NEXT_PUBLIC_SITE_URL?.startsWith("https") ?? false;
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
  await store.deleteUser(await need(c));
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
  }), logos: await logosFor([...new Set((Array.isArray(all) ? all.slice(0, 100) : names).filter((x: unknown) => typeof x === "string").map((x: string) => x.slice(0, 60)))]) });
});

app.post("/images", async (c) => {
  if (!c.req.header("content-type")?.startsWith("image/")) throw new Oops(400, "Send a picture.");
  return c.json(await store.addImage(await need(c), Buffer.from(await c.req.arrayBuffer())), 201);
});

app.post("/plays", async (c) => c.json({ id: await store.addPlay(await need(c), await json(c)) }, 201));
app.get("/plays/:id", async (c) => {
  const result = await store.getResult(c.req.param("id"));
  if (!result) throw new Oops(404, "This result is gone.");
  return c.json(result);
});

const inRoom = async (c: Context, user: Awaited<ReturnType<typeof viewer>>, work: (code: string) => Promise<unknown>) =>
  c.json(await party.guarded(party.ipOf(c.req.raw.headers), user, c.req.param("code")!, () => work(c.req.param("code")!)) as object);
app.post("/parties", async (c) => c.json({ code: await party.createParty(await need(c), await json(c)) }, 201));
app.get("/parties/:code", async (c) => { const user = await viewer(c); return inRoom(c, user, (code) => party.getParty(code, user)); });
for (const [path, act] of [["join", party.joinParty], ["answer", party.answerParty], ["host", party.hostParty]] as const)
  app.post(`/parties/:code/${path}`, async (c) => { const [user, body] = [await need(c), await json(c)]; return inRoom(c, user, (code) => act(user, code, body)); });
app.post("/parties/:code/leave", async (c) => {
  await party.leaveParty(await need(c), c.req.param("code"));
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

function admin(c: Context) {
  const want = Buffer.from(process.env.ADMIN_TOKEN ?? "");
  const got = Buffer.from(token(c) ?? "");
  if (want.length < 16 || want.length !== got.length || !timingSafeEqual(want, got)) throw new Oops(403, "No.");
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

const handler = (req: Request) => app.fetch(req);
export { handler as GET, handler as POST, handler as PATCH, handler as DELETE };

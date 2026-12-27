import { renderToString } from "react-dom/server";
import { App } from "../components/App.tsx";
import type { Page, View } from "../lib/page.ts";
import { app as api, ipOf, viewer } from "./api.ts";
import { picture } from "./card.tsx";
import { cache } from "./db.ts";
import { getGroup } from "./party.ts";
import { qr } from "./qr.ts";
import { getParty } from "./room.ts";
import { Oops, getDaily, getList, getResult, listLists } from "./store.ts";
import { Hono, type Context } from "hono";

export { Limiter, Room } from "./room.ts";
export { Tug } from "./tug.ts";

type Ctx = Context<{ Bindings: Env }>;
/** A page plus what search engines and chat apps should know about it. */
type Found = { view: View; title?: string; description?: string; image?: string; noindex?: boolean; status?: 404; path?: string };
const GONE: Found = { view: { kind: "gone" }, title: "Not found", noindex: true, status: 404 };
const DESCRIPTION = "Quick games in, your ranking out. Then find out who disagrees.";

const PAGES: [RegExp, (c: Ctx, id: string, query: URLSearchParams) => Promise<Found>][] = [
  [/^\/$/, async (c, _, query) => {
    const [q, sort, page] = [query.get("q") ?? "", query.get("sort") ?? "hot", Math.max(0, Math.floor(Number(query.get("page"))) || 0)];
    const me = await viewer(c);
    const [found, daily] = await Promise.all([listLists({ search: q, sort, page, viewer: me }), !q && !page ? getDaily(me) : null]);
    return { view: { kind: "home", q, sort, page, ...found, daily, name: me?.name } };
  }],
  [/^\/l\/(\w+)$/, async (c, id, query) => {
    const me = await viewer(c);
    const list = await getList(id, me);
    if (!list) return GONE;
    return { view: { kind: "list", list, isNew: query.has("new"), name: me?.name }, title: list.title, description: `Rank ${list.items.slice(0, 3).map((x) => x.name).join(", ")} and more. Takes about a minute.` };
  }],
  [/^\/l\/(\w+)\/play$/, async (c, id, query) => {
    const list = await getList(id, await viewer(c));
    return list ? { view: { kind: "play", list, vs: query.get("vs") ?? undefined }, title: "Playing", noindex: true } : GONE;
  }],
  [/^\/r\/(\w+)$/, async (c, id, query) => {
    const [r, me] = await Promise.all([getResult(id), viewer(c)]);
    if (!r) return GONE;
    const mine = me?.id === r.userId;
    return { view: { kind: "result", result: r, mine, fresh: mine && query.has("new") }, title: `${r.name} crowned ${r.list.items[r.order[0]].name}`, description: `See the full "${r.list.title}" tier list, then play it yourself and compare.`, image: `/r/${r.id}/card?c=og`, noindex: true };
  }],
  [/^\/g\/(\w+)$/, async (c, id) => {
    const [r, me] = await Promise.all([getGroup(id), viewer(c)]);
    if (!r) return GONE;
    return { view: { kind: "group", result: r, name: me?.name }, title: `${r.name} crowned ${r.list.items[r.order[0]].name}`, description: `The tier list they made together for "${r.list.title}". Start a party and make yours.`, image: `/g/${r.id}/card?c=og`, noindex: true };
  }],
  [/^\/p\/([^/]+)$/, async (c, code) => {
    const me = await viewer(c);
    try {
      const p = await getParty(c.env, ipOf(c.req.raw.headers), code, me);
      const host = p.players.find((x) => x.id === p.hostId)?.name;
      return { view: { kind: "party", party: p, name: me && me.name !== "Guest" ? me.name : "" }, path: `/p/${p.code}`, title: host ? `Join ${host}'s party` : "Join the party", description: `Rank "${p.list.title}" together, live. Code: ${p.code}`, noindex: true };
    } catch (e) {
      if (e instanceof Oops) return { view: { kind: "noparty" }, title: "Party", noindex: true, status: 404 };
      throw e;
    }
  }],
  [/^\/create$/, async () => ({ view: { kind: "create" }, title: "Make a list" })],
  [/^\/games$/, async (_, __, query) => ({ view: { kind: "games" }, noindex: true, ...(query.has("tug") ? { title: "Tug of war", description: "Grab the rope. Whoever taps faster wins." } : { title: "Games on trial" }) })],
  [/^\/me$/, async () => ({ view: { kind: "me" }, title: "You", noindex: true })],
  [/^\/privacy$/, async () => ({ view: { kind: "privacy" }, title: "Privacy" })],
  [/^\/terms$/, async () => ({ view: { kind: "terms" }, title: "Terms" })],
];

async function find(c: Ctx, path: string, search: string): Promise<{ page: Page; found: Found }> {
  const { origin, host } = new URL(c.req.url);
  let found = GONE;
  for (const [pattern, load] of PAGES) {
    const hit = path.match(pattern);
    if (hit) { found = await load(c, decodeURIComponent(hit[1] ?? ""), new URLSearchParams(search)); break; }
  }
  const ads = c.env.ADSENSE_CLIENT ? { client: c.env.ADSENSE_CLIENT, slot: c.env.ADSENSE_SLOT } : null;
  return { found, page: { view: found.view, path: (found.path ?? path) + search, title: found.title ? `${found.title} | Tierdrop` : "Tierdrop: tier lists you play", site: { origin, host, contact: c.env.CONTACT_EMAIL, ads } } };
}

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const still = { push() {}, replace() {}, refresh() {} };

function head({ page, found }: { page: Page; found: Found }) {
  const meta = (key: string, value: string | undefined, kind = "property") => (value ? `<meta ${kind}="${key}" content="${escape(value)}" />` : "");
  const image = found.image && page.site.origin + found.image;
  return [
    `<title>${escape(page.title)}</title>`, meta("description", found.description ?? DESCRIPTION, "name"), found.noindex ? meta("robots", "noindex", "name") : "",
    meta("og:site_name", "Tierdrop"), meta("og:type", "website"), meta("og:title", found.title ?? page.title), meta("og:description", found.description ?? DESCRIPTION),
    meta("og:image", image), ...(image ? [meta("og:image:width", "1200"), meta("og:image:height", "630"), meta("twitter:card", "summary_large_image", "name")] : []),
  ].join("");
}

const site = new Hono<{ Bindings: Env }>();
/** Real addresses only work encrypted. Local ones, like localhost and 10.0.2.2, stay as they are. */
site.use(async (c, next) => {
  const url = new URL(c.req.url);
  if (url.protocol !== "http:" || !/\.[a-z]+$/.test(url.hostname)) return next();
  url.protocol = "https:";
  return c.redirect(url.href, 308);
});
site.route("/", api);

site.get("/i/:id", async (c) => {
  const kept = await cache().match(c.req.url);
  if (kept) return kept;
  const image = await c.env.PICTURES.get(c.req.param("id"));
  if (!image) return c.text("Not found", 404);
  const res = new Response(image.body, { headers: { "content-type": image.httpMetadata?.contentType ?? "image/webp", "cache-control": "public, max-age=604800", "x-content-type-options": "nosniff" } });
  c.executionCtx.waitUntil(cache().put(c.req.url, res.clone()));
  return res;
});
site.get("/r/:id/card", async (c) => picture(await getResult(c.req.param("id")), c.req.raw, c.env, c.executionCtx as ExecutionContext));
site.get("/g/:id/card", async (c) => picture(await getGroup(c.req.param("id")), c.req.raw, c.env, c.executionCtx as ExecutionContext));

/** The invite as a QR code. Drawn without looking the party up, since the code is all it says. */
site.get("/p/:code{[A-Z]{4}}/qr", (c) =>
  new Response(qr(`${new URL(c.req.url).origin}/p/${c.req.param("code")}`), { headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } }));

/** The live line of a tug of war, and the QR code that gets people onto it. */
site.get("/tug/:code{[A-Z]{5}}", async (c) => {
  if (c.req.header("upgrade") !== "websocket") return c.text("This is for the game itself.", 426);
  if ((await c.env.LIMITS.getByName(ipOf(c.req.raw.headers)).hits("tug", 600_000, true)) >= 150) return c.text("Too many tries. Give it ten minutes.", 429);
  return c.env.TUGS.getByName(c.req.param("code")).fetch(c.req.raw);
});
site.get("/tug/:code{[A-Z]{5}}/qr", (c) =>
  new Response(qr(`${new URL(c.req.url).origin}/games?tug=${c.req.param("code")}`), { headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } }));

/** Lets Android verify that share links may open straight in the app. */
site.get("/.well-known/assetlinks.json", (c) => {
  const prints = c.env.ANDROID_CERT_SHA256.split(",").map((s) => s.trim()).filter(Boolean);
  return c.json(prints.length ? [{ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: "com.tierdrop.app", sha256_cert_fingerprints: prints } }] : []);
});
site.get("/ads.txt", (c) => (c.env.ADSENSE_CLIENT ? c.text(`google.com, ${c.env.ADSENSE_CLIENT.replace("ca-", "")}, DIRECT, f08c47fec0942fa0\n`) : c.text("Not found", 404)));

/** Pages as data, for moving around without reloading. */
site.get("/_page/*", async (c) => {
  const { pathname, search } = new URL(c.req.url);
  const { page, found } = await find(c, pathname.slice(6), search);
  return c.json(page, found.status ?? 200, { "cache-control": "no-store" });
});
site.get("*", async (c) => {
  const { pathname, search } = new URL(c.req.url);
  const [{ page, found }, shell] = await Promise.all([find(c, pathname, search), c.env.ASSETS.fetch(new URL("/index.html", c.req.url)).then((r) => r.text())]);
  if (!shell.includes("<!--page-->")) throw new Error("The built site is missing. Run npm run build.");
  if (found.path && found.path !== pathname) return c.redirect(page.path);
  // Functions as replacements, because names may contain $.
  const html = shell
    .replace("<!--head-->", () => head({ page, found }))
    .replace("<!--page-->", () => renderToString(<App page={page} router={still} />))
    .replace("<!--data-->", () => `<script id="data" type="application/json">${JSON.stringify(page).replace(/</g, "\\u003c")}</script>`);
  return c.html(html, found.status ?? 200, { "cache-control": "private, no-cache" });
});
site.onError((e, c) => {
  console.error(e);
  return c.text("Something broke on our side. Try again in a minute.", 500);
});

export default site;

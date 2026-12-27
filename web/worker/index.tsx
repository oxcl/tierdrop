import { renderToString } from "react-dom/server";
import { App } from "../components/App.tsx";
import type { Page, View } from "../lib/page.ts";
import { app as api, ipOf, viewer } from "./api.ts";
import { resultCard, setCard } from "./card.tsx";
import { cache } from "./db.ts";
import { qr } from "./qr.ts";
import { gameOf } from "../lib/games.ts";
import { throttle } from "./limit.ts";
import { Oops, feed, getResult, getSet, withNumbers } from "./store.ts";
import { Hono, type Context } from "hono";

export { Limiter } from "./limit.ts";
export { Tug } from "./tug.ts";

type Ctx = Context<{ Bindings: Env }>;
/** A page plus what search engines and chat apps should know about it. */
type Found = { view: View; title?: string; description?: string; image?: string; noindex?: boolean; status?: 404; path?: string };
const GONE: Found = { view: { kind: "gone" }, title: "Not found", noindex: true, status: 404 };
const DESCRIPTION = "Ideal types, K-pop, cars, food and whatever people come up with. Pick your number one, then see who disagrees.";

/** What a finished game says about itself in a chat. */
const boast = (r: NonNullable<Awaited<ReturnType<typeof getResult>>>) => {
  const [who, top] = [r.name === "Guest" ? "Someone" : r.name, r.set.pics[r.outcome[0][0]].name || "this one"];
  return r.game === "fmk" ? `${who} played Fuck, Marry, Kill` : r.game === "team" ? `${who}'s $15 team` : r.game === "mini" ? `${who}'s tier list` : `${who} picked ${top}`;
};

const PAGES: [RegExp, (c: Ctx, id: string, query: URLSearchParams, second: string) => Promise<Found>][] = [
  [/^\/$/, async (c) => ({ view: { kind: "home", cards: await feed(await viewer(c)) } })],
  // What someone made on their own device. Only their browser knows what's in it.
  [/^\/set\/mine$/, async () => ({ view: { kind: "set", set: null }, title: "My photos", noindex: true })],
  [/^\/set\/(\w+)(?:\/(\w+))?$/, async (c, id, query, game) => {
    const me = await viewer(c);
    const vs = query.get("vs");
    const [set, other] = await Promise.all([getSet(id, me), vs ? getResult(vs) : null]);
    const g = gameOf(game);
    if (!set || (game && !g)) return GONE;
    return {
      view: { kind: "set", set: await withNumbers(set), game: g?.id, vs: other && other.set.id === set.id && other.game === game ? other : undefined },
      title: g ? `${g.name}: ${set.title}` : set.title, description: g?.line, image: `/set/${id}/card`, noindex: !!g || !!set.authorId,
    };
  }],
  [/^\/r\/(\w+)$/, async (_, id) => {
    const r = await getResult(id);
    return r ? { view: { kind: "result", result: r }, title: boast(r), description: `${gameOf(r.game)!.name}: ${r.set.title}. Play the same one and compare.`, image: `/r/${r.id}/card?c=og`, noindex: true } : GONE;
  }],
  [/^\/t\/([A-Z]{5})$/, async (_, code) => ({ view: { kind: "tug", code }, title: "Tug of war", description: "Grab the rope. Whoever taps faster wins.", noindex: true })],
  [/^\/create$/, async () => ({ view: { kind: "create" }, title: "Your own photos" })],
  [/^\/me$/, async () => ({ view: { kind: "me" }, title: "You", noindex: true })],
  [/^\/privacy$/, async () => ({ view: { kind: "privacy" }, title: "Privacy" })],
  [/^\/terms$/, async () => ({ view: { kind: "terms" }, title: "Terms" })],
];

async function find(c: Ctx, path: string, search: string): Promise<{ page: Page; found: Found }> {
  const { origin, host } = new URL(c.req.url);
  let found = GONE;
  for (const [pattern, load] of PAGES) {
    const hit = path.match(pattern);
    if (hit) { found = await load(c, decodeURIComponent(hit[1] ?? ""), new URLSearchParams(search), hit[2] ?? ""); break; }
  }
  const ads = c.env.ADSENSE_CLIENT ? { client: c.env.ADSENSE_CLIENT, slot: c.env.ADSENSE_SLOT } : null;
  return { found, page: { view: found.view, path: (found.path ?? path) + search, title: found.title ? `${found.title} | Tierdrop` : "Tierdrop: who's your number one?", site: { origin, host, contact: c.env.CONTACT_EMAIL, ads } } };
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
site.get("/r/:id/card", async (c) => resultCard(await getResult(c.req.param("id")), c.req.raw, c.env, c.executionCtx as ExecutionContext));
site.get("/set/:id/card", async (c) => setCard(await getSet(c.req.param("id")), c.req.raw, c.env, c.executionCtx as ExecutionContext));

// Where the version before this one had its pages.
for (const old of ["/l/*", "/p/*", "/g/*", "/games"]) site.get(old, (c) => c.redirect("/"));

/** The live line of a tug of war, and the QR code that gets people onto it. */
site.get("/tug/:code{[A-Z]{5}}", async (c) => {
  if (c.req.header("upgrade") !== "websocket") return c.text("This is for the game itself.", 426);
  await throttle(c.env, ipOf(c.req.raw.headers), "tug", 150, 600_000);
  return c.env.TUGS.getByName(c.req.param("code")).fetch(c.req.raw);
});
site.get("/tug/:code{[A-Z]{5}}/qr", (c) =>
  new Response(qr(`${new URL(c.req.url).origin}/t/${c.req.param("code")}`), { headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } }));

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
  if (e instanceof Oops) return c.text(e.message, e.status);
  console.error(e);
  return c.text("Something broke on our side. Try again in a minute.", 500);
});

export default site;

import { ImageResponse } from "takumi-js/response";
import type { ReactNode } from "react";
import { artOf } from "../lib/art.ts";
import { TIERS } from "../lib/engine.ts";
import { TIER_COLORS, poster, tileColor } from "../lib/site.ts";
import type { Item, Result } from "../lib/types.ts";
import { cache } from "./db.ts";

const CROWN = { name: "", emoji: "👑", image: null };
let fonts: Promise<ArrayBuffer[]> | undefined;
/** A file of ours, whether it's part of the site or in the bucket. */
const bytes = async (env: Env, path: string): Promise<ArrayBuffer | null> => {
  if (path.startsWith("/i/")) return (await (await env.PICTURES.get(path.slice(3)))?.arrayBuffer()) ?? null;
  const res = await env.ASSETS.fetch(`https://site${path}`);
  return res.ok ? res.arrayBuffer() : null;
};
const rays = (color: string, y: number) => {
  const wedge = Array.from({ length: 14 }, (_, k) => {
    const [a, b] = [(k / 14) * 2 * Math.PI, ((k + 0.5) / 14) * 2 * Math.PI];
    return `M540 ${y}L${540 + 2200 * Math.cos(a)} ${y + 2200 * Math.sin(a)}L${540 + 2200 * Math.cos(b)} ${y + 2200 * Math.sin(b)}Z`;
  }).join("");
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920"><path d="${wedge}" fill="${color}" opacity=".55"/></svg>`)}`;
};

/** Everything a picture shows. A group's result fits too. */
export type Drawable = Omit<Result, "userId">;

/** The pictures people post. c=tiers|winner|take are 1080x1920 for stories, c=og is 1200x630 for link previews. */
export async function picture(r: Drawable | null, req: Request, env: Env, ctx: ExecutionContext) {
  if (!r) return new Response("Not found", { status: 404 });
  const { origin, host, pathname, searchParams } = new URL(req.url);
  const asked = searchParams.get("c") ?? "";
  const kind = asked === "winner" || asked === "og" || (asked === "take" && (r.hotTake || r.vs?.clash)) ? asked : "tiers";
  // Drawing is the most work the site does, so each picture is drawn once and kept until what it says changes.
  const key = `${origin}${pathname}?${new URLSearchParams({ kind, name: r.name, take: JSON.stringify(r.hotTake) })}`;
  const hit = await cache().match(key);
  if (hit) return hit;
  const res = new Response(await draw(r, kind, host, env), { headers: { "content-type": "image/png", "cache-control": "public, max-age=300, s-maxage=86400" } });
  ctx.waitUntil(cache().put(key, res.clone()));
  return res;
}

async function draw(r: Drawable, kind: string, host: string, env: Env): Promise<ArrayBuffer> {
  const og = kind === "og";
  const [fredoka, nunito] = await (fonts ??= Promise.all(["Fredoka-Bold", "Nunito-ExtraBold"].map(async (f) => (await bytes(env, `/fonts/${f}.ttf`))!)));
  const [bg, edge] = poster(r.list.id);
  const items = r.list.items;
  const winner = items[r.order[0]];

  // How many stickers fit: big when there are few items, smaller when there are many.
  const rows = TIERS.map((name, k) => ({ name, k, all: r.order.filter((_, pos) => r.tiers[pos] === k) })).filter((x) => x.all.length);
  const widest = Math.max(...rows.map((x) => x.all.length));
  const perRow = og ? Math.min(6, Math.max(4, widest)) : Math.min(7, Math.max(4, widest));
  const size = Math.floor((og ? 500 : 800) / perRow);
  const tile = Math.min(size, og ? 100 : 170, og ? 100 : Math.floor(820 / rows.length) - 28);
  const shown = rows.map((x) => ({ ...x, items: x.all.slice(0, x.all.length > perRow ? perRow - 1 : perRow) }));

  const used = [CROWN, winner, ...(kind === "winner" ? [] : kind === "take" ? [items[(r.hotTake ?? r.vs?.clash)?.item ?? 0]] : shown.flatMap((x) => x.items).map((k) => items[k]))];
  const paths = [...new Set(used.map(artOf))].filter(Boolean);
  const images = (await Promise.all(paths.map(async (src) => ({ src, data: await bytes(env, src) })))).flatMap(({ src, data }) => (data ? [{ src, data }] : []));
  const art = (x: Item) => images.find((i) => i.src === artOf(x))?.src;
  const crown = art(CROWN);
  const Sticker = ({ item, size }: { item: Item; size: number }) => {
    const src = art(item);
    if (src) return <img src={src} width={size} height={size} />;
    const inner = size * 0.86;
    const border = size * 0.045;
    return (
      <div style={{ display: "flex", width: size, height: size, alignItems: "center", justifyContent: "center" }}>
        <div style={{ display: "flex", width: inner, height: inner, borderRadius: inner * 0.2, border: `${border}px solid #fff`, background: tileColor(item.name), overflow: "hidden", alignItems: "center", justifyContent: "center", textAlign: "center", lineHeight: 1.05, fontFamily: "Fredoka", color: "#20253a", padding: size * 0.02, fontSize: size * (item.name.length > 14 ? 0.12 : item.name.length > 8 ? 0.145 : 0.19), boxShadow: `0 ${size * 0.03}px 0 rgba(20,23,44,.25)` }}>
          {item.name}
        </div>
      </div>
    );
  };
  const who = r.name === "Guest" ? "My" : `${r.name}'s`;
  const fit = (text: string, big: number, room: number) => Math.min(big, (room / Math.max(6, text.length)) * 1.75);
  const board = (
    <div style={{ display: "flex", flexDirection: "column", width: og ? 640 : 960, background: "#1a1d35", borderRadius: 44, padding: og ? 12 : 16, gap: og ? 8 : 12, boxShadow: `0 14px 0 ${edge}` }}>
      {shown.map((x) => (
        <div key={x.name} style={{ display: "flex", alignItems: "center", background: "#2a2e4d", borderRadius: 30, overflow: "hidden", height: tile + (og ? 6 : 16) }}>
          <div style={{ display: "flex", width: og ? 78 : 112, height: "100%", background: TIER_COLORS[x.k], alignItems: "center", justifyContent: "center", fontSize: og ? 46 : 74, fontFamily: "Fredoka", color: "#20253a" }}>{x.name}</div>
          <div style={{ display: "flex", paddingLeft: 8 }}>
            {x.items.map((k) => <Sticker key={k} item={items[k]} size={tile} />)}
            {x.all.length > x.items.length && <div style={{ display: "flex", width: tile, height: tile, alignItems: "center", justifyContent: "center", fontSize: tile * 0.36, color: "#c6cbe6", fontFamily: "Fredoka" }}>+{x.all.length - x.items.length}</div>}
          </div>
        </div>
      ))}
    </div>
  );
  const foot = (text: string) => (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{ display: "flex", fontFamily: "Fredoka", fontSize: 58, color: "#20253a", background: "#ffc53d", padding: "20px 52px 24px", borderRadius: 40, boxShadow: "0 12px 0 #db9e12" }}>{text}</div>
      <div style={{ display: "flex", marginTop: 34, fontSize: 40, color: "#fff" }}>{host}</div>
    </div>
  );
  const kingly = (size: number) => (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
      {crown && <img src={crown} width={size * 0.36} height={size * 0.36} style={{ marginBottom: -size * 0.13 }} />}
      <Sticker item={winner} size={size} />
    </div>
  );
  const title = (size: number) => <div style={{ display: "flex", justifyContent: "center", textAlign: "center", fontSize: size, color: "#fff", lineHeight: 1.15 }}>{r.list.title}</div>;
  const name = (big: number, room: number) => <div style={{ display: "flex", justifyContent: "center", textAlign: "center", fontFamily: "Fredoka", color: "#fff", lineHeight: 1, fontSize: fit(winner.name, big, room) }}>{winner.name}</div>;

  const Column = ({ children }: { children: ReactNode }) => <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", alignItems: "center", justifyContent: "space-between" }}>{children}</div>;
  let body;
  if (og)
    body = (
      <div style={{ display: "flex", width: "100%", alignItems: "center", justifyContent: "space-between", padding: "0 40px" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 450, gap: 8 }}>{title(32)}{kingly(270)}{name(72, 400)}</div>
        {board}
      </div>
    );
  else if (kind === "winner")
    body = (<Column>{title(56)}<div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 20 }}>{kingly(780)}<div style={{ display: "flex", fontSize: 60, color: "#fff" }}>{who} number one</div>{name(190, 960)}</div>{foot("Yours is wrong. Prove it.")}</Column>);
  else if (kind === "take") {
    const t = r.hotTake ?? { item: r.vs!.clash!.item, mine: r.vs!.clash!.mine, crowd: r.vs!.clash!.theirs };
    const x = items[t.item];
    const them = r.hotTake ? "Everyone else" : r.vs!.name === "Guest" ? "My friend" : r.vs!.name;
    const spot = (label: string, pos: number, on: boolean) => (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 450, padding: "26px 0 34px", borderRadius: 44, background: on ? "#ffc53d" : "#1a1d35", color: on ? "#20253a" : "#fff" }}>
        <div style={{ display: "flex", fontSize: 44 }}>{label}</div><div style={{ display: "flex", fontFamily: "Fredoka", fontSize: 170, lineHeight: 1 }}>#{pos + 1}</div>
      </div>
    );
    body = (<Column>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>{title(48)}<div style={{ display: "flex", fontFamily: "Fredoka", fontSize: 170, color: "#fff", lineHeight: 1 }}>Hot take</div></div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 24 }}><Sticker item={x} size={600} /><div style={{ display: "flex", fontFamily: "Fredoka", color: "#fff", lineHeight: 1, fontSize: fit(x.name, 120, 960) }}>{x.name}</div><div style={{ display: "flex", gap: 40, marginTop: 20 }}>{spot(r.name === "Guest" ? "Me" : r.name, t.mine, true)}{spot(them, t.crowd, false)}</div></div>
      {foot("Whose side are you on?")}
    </Column>);
  } else {
    const roomy = rows.length * (tile + 28) < 760;
    body = (<Column><div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>{title(r.list.title.length > 34 ? 44 : 54)}{kingly((roomy ? 470 : 300) - (r.list.title.length > 34 ? 70 : 0))}<div style={{ display: "flex", fontSize: 44, color: "#fff" }}>{who} winner</div>{name(120, 960)}</div>{board}{foot("Agree? Rank yours.")}</Column>);
  }
  const res = new ImageResponse(
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: bg, alignItems: "center", justifyContent: og ? "center" : "space-between", padding: og ? 0 : "84px 0 70px", fontFamily: "Nunito", position: "relative" }}>
      <img src={rays(edge, kind === "tiers" ? 520 : 830)} width={og ? 1200 : 1080} height={og ? 2133 : 1920} style={{ position: "absolute", top: og ? -250 : 0, left: og ? -260 : 0 }} />
      {/* Placed like the rays, so it's drawn on top of them. */}
      <div style={{ display: "flex", position: "relative", width: "100%", height: "100%", alignItems: "center", justifyContent: "center" }}>{body}</div>
    </div>,
    {
      width: og ? 1200 : 1080, height: og ? 630 : 1920,
      images,
      fonts: [{ name: "Nunito", data: nunito, weight: 800 }, { name: "Fredoka", data: fredoka, weight: 700 }],
    },
  );
  return res.arrayBuffer();
}

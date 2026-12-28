import { ImageResponse } from "takumi-js/response";
import type { ReactNode } from "react";
import { type Shared, across, gameOf, markOf } from "../lib/games.ts";
import type { Round } from "../lib/mix.ts";
import type { PhotoSet, Pic, Shot } from "../lib/types.ts";
import { HOME } from "../lib/site.ts";
import type { Who } from "../lib/people.ts";
import { cache } from "./db.ts";

let font: Promise<ArrayBuffer> | undefined;
/** A file of ours, whether it's part of the site or in the bucket. */
const bytes = async (env: Env, path: string): Promise<ArrayBuffer | null> => {
  if (path.startsWith("/i/")) return (await (await env.PICTURES.get(path.slice(3)))?.arrayBuffer()) ?? null;
  const res = await env.ASSETS.fetch(`https://site${encodeURI(path)}`);
  return res.ok ? res.arrayBuffer() : null;
};

/** Drawing is the most work the site does, so each picture is drawn once and kept. `says` is whatever could still change about it. */
async function kept(req: Request, ctx: ExecutionContext, says: string, draw: () => Promise<ArrayBuffer>) {
  const { origin, pathname } = new URL(req.url);
  const key = `${origin}${pathname}?${new URLSearchParams({ look: "6", says })}`;
  const hit = await cache().match(key);
  if (hit) return hit;
  const res = new Response(await draw(), { headers: { "content-type": "image/png", "cache-control": "public, max-age=300, s-maxage=86400" } });
  ctx.waitUntil(cache().put(key, res.clone()));
  return res;
}

async function render(env: Env, body: ReactNode, [width, height]: [number, number], shots: Shot[]) {
  const data = await (font ??= bytes(env, "/fonts/Nunito-ExtraBold.ttf").then((x) => x!));
  const images = (await Promise.all([...new Set(shots.map((s) => s.src))].map(async (src) => ({ src, data: await bytes(env, src) })))).flatMap(({ src, data }) => (data ? [{ src, data }] : []));
  return new ImageResponse(
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: "#0c0c10", color: "#fff", fontFamily: "Nunito", position: "relative" }}>{body}</div>,
    { width, height, images, fonts: [{ name: "Nunito", data, weight: 800 }] },
  ).arrayBuffer();
}

const Logo = ({ size }: { size: number }) => (
  <div style={{ display: "flex", alignItems: "center", gap: size * 0.28, fontSize: size }}><img src="/icon.svg" width={size * 0.86} height={size * 1.1} />ZuzuPick</div>
);
const LOGO: Shot = { src: "/icon.svg" };

const Photo = ({ pic, w, h, r = 0, label, color, name }: { pic: Pic; w: number; h: number; r?: number; label?: string; color?: string; name?: number }) => (
  <div style={{ display: "flex", position: "relative", width: w, height: h, borderRadius: r, overflow: "hidden", background: "#000", flexShrink: 0 }}>
    <img src={pic.src} width={w} height={h} style={{ width: w, height: h, objectFit: pic.wide || pic.safe ? "contain" : "cover", objectPosition: pic.wide || pic.safe ? "50% 50%" : (pic.at ?? "50% 25%") }} />
    {!!name && !!pic.name && <div style={{ display: "flex", position: "absolute", left: 0, right: 0, bottom: 0, padding: `${name * 2}px 8px ${name * 0.5}px`, justifyContent: "center", textAlign: "center", fontSize: name, lineHeight: 1.05, backgroundImage: "linear-gradient(rgba(0,0,0,0), rgba(0,0,0,.85))" }}>{pic.name}</div>}
    {label && <div style={{ display: "flex", position: "absolute", left: 8, top: 8, padding: "2px 16px 5px", borderRadius: 40, background: color ?? "rgba(0,0,0,.7)", color: !color || ["#ff3d7f", "#5b6078", "#1f9d55", "#7c4dff"].includes(color) ? "#fff" : "#20253a", fontSize: 28 }}>{label}</div>}
  </div>
);

/** The best of a round in a few photos, with what happened to them. */
const gist = (r: Round, most: number) => r.outcome.slice(0, most).map(([k, v], at) => ({ k, ...markOf(r.game, v, at) }));
const Gist = ({ r, round, w, h, most }: { r: Shared; round: Round; w: number; h: number; most: number }) => {
  const all = gist(round, Math.min(most, Math.max(3, across(round.game, 5))));
  return (
    <div style={{ display: "flex", flexDirection: "column", width: w, gap: 6 }}>
      <div style={{ display: "flex", fontSize: 28, opacity: 0.8, height: 36 }}>{gameOf(round.game)!.name}</div>
      <div style={{ display: "flex", gap: 8, height: h - 42 }}>{all.map(({ k, label, color }) => <Photo key={k} pic={r.set.pics[k]} w={(w - 8 * (all.length - 1)) / all.length} h={h - 42} r={18} label={label} color={color} />)}</div>
    </div>
  );
};

/** What people post: who won, and the rounds before that. 1080x1920 for stories, or with c=og 1200x630 for link previews. */
export async function resultCard(r: Shared | null, req: Request, env: Env, ctx: ExecutionContext) {
  if (!r) return new Response("Not found", { status: 404 });
  const { searchParams } = new URL(req.url);
  const og = searchParams.get("c") === "og";
  const [W, H] = og ? [1200, 630] : [1080, 1920];
  return kept(req, ctx, `${og}${r.name}`, async () => {
    const winner = r.set.pics[r.best];
    // The last round says who won, and that's the big photo already.
    const before = r.rounds.length > 1 ? r.rounds.slice(0, -1) : r.rounds;
    const shown = before.slice(0, og ? 2 : 4);
    const text = (
      <div style={{ display: "flex", flexDirection: "column", alignItems: og ? "flex-start" : "center", gap: 4 }}>
        <div style={{ display: "flex", fontSize: og ? 32 : 46, color: "#ffc53d" }}>{`${r.name === "Guest" ? "My" : `${r.name}'s`} number one`}</div>
        {winner.name && <div style={{ display: "flex", fontSize: Math.min(og ? 80 : 130, ((og ? 520 : 960) / Math.max(5, winner.name.length)) * 1.7), lineHeight: 1.02, textAlign: og ? "left" : "center" }}>{winner.name}</div>}
      </div>
    );
    const shots = [winner, ...shown.flatMap((x) => gist(x, 5).map(({ k }) => r.set.pics[k]))];
    if (og) return render(env, (
      <div style={{ display: "flex", width: W, height: H }}>
        <Photo pic={winner} w={560} h={H} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1, padding: "34px 40px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}><Logo size={34} />{text}</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>{shown.map((x) => <Gist key={x.game} r={r} round={x} w={560} h={175} most={4} />)}</div>
          <div style={{ display: "flex", fontSize: 28, opacity: 0.8 }}>{`${r.set.title} · ${HOME}`}</div>
        </div>
      </div>
    ), [W, H], [...shots, LOGO]);
    // However many rounds there are, they fill what the winner leaves.
    const tall = Math.min(300, (900 - 16 * (shown.length - 1)) / shown.length);
    const high = H - 160 - (tall + 16) * shown.length;
    return render(env, (
      <div style={{ display: "flex", width: W, height: H, position: "relative" }}>
        <div style={{ display: "flex", position: "absolute", left: 0, top: 0 }}><Photo pic={winner} w={W} h={high} /></div>
        <div style={{ display: "flex", position: "absolute", left: 0, top: 0, width: W, height: high, flexDirection: "column", justifyContent: "flex-end", alignItems: "center", padding: "0 50px 26px", backgroundImage: "linear-gradient(rgba(12,12,16,.6) 0%, rgba(12,12,16,0) 16%, rgba(12,12,16,0) 50%, rgba(12,12,16,1) 100%)" }}>{text}</div>
        <div style={{ display: "flex", position: "absolute", left: 50, top: high + 6, flexDirection: "column", gap: 16 }}>{shown.map((x) => <Gist key={x.game} r={r} round={x} w={980} h={tall} most={5} />)}</div>
        <div style={{ display: "flex", position: "absolute", left: 50, bottom: 44, width: 980, justifyContent: "space-between", alignItems: "center", fontSize: 38 }}><div style={{ display: "flex", background: "#ff3d7f", padding: "12px 38px 16px", borderRadius: 50 }}>Yours?</div><div style={{ display: "flex", opacity: 0.8 }}>{HOME}</div></div>
        <div style={{ display: "flex", position: "absolute", left: 0, right: 0, top: 50, flexDirection: "column", alignItems: "center", gap: 6, fontSize: 40 }}><Logo size={58} />{r.set.title}</div>
      </div>
    ), [W, H], [...shots, LOGO]);
  });
}

/** Four from the set, side by side. */
export async function setCard(set: PhotoSet | null, req: Request, env: Env, ctx: ExecutionContext) {
  if (!set) return new Response("Not found", { status: 404 });
  const four = set.pics.slice(0, 4);
  return kept(req, ctx, set.title, () => render(env, (
    <div style={{ display: "flex", position: "relative", width: 1200, height: 630 }}>
      {four.map((p, k) => <Photo key={k} pic={p} w={300} h={630} />)}
      <div style={{ display: "flex", position: "absolute", left: 0, top: 0, width: 1200, height: 150, justifyContent: "center", paddingTop: 28, backgroundImage: "linear-gradient(rgba(0,0,0,.75), rgba(0,0,0,0))" }}><Logo size={46} /></div>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", position: "absolute", left: 0, top: 0, width: 1200, height: 630, padding: "0 40px 44px", backgroundImage: "linear-gradient(rgba(0,0,0,0) 40%, rgba(0,0,0,.9))" }}>
        <div style={{ display: "flex", fontSize: Math.min(110, 1900 / Math.max(6, set.title.length)), lineHeight: 1.05, textAlign: "center" }}>{set.title}</div>
        <div style={{ display: "flex", fontSize: 36, opacity: 0.85 }}>{HOME}</div>
      </div>
    </div>
  ), [1200, 630], [...four, LOGO]));
}

/** Two of them, and the question. */
export async function duelCard(both: [Who, Who] | null, req: Request, env: Env, ctx: ExecutionContext) {
  if (!both) return new Response("Not found", { status: 404 });
  return kept(req, ctx, "", () => render(env, (
    <div style={{ display: "flex", position: "relative", width: 1200, height: 630 }}>
      {both.map(({ pic, name }) => (
        <div key={name} style={{ display: "flex", position: "relative", width: 600, height: 630 }}>
          <Photo pic={pic} w={600} h={630} />
          <div style={{ display: "flex", position: "absolute", left: 0, bottom: 0, width: 600, padding: "120px 24px 34px", justifyContent: "center", textAlign: "center", fontSize: Math.min(68, 1000 / Math.max(6, name.length)), lineHeight: 1.05, backgroundImage: "linear-gradient(rgba(0,0,0,0), rgba(0,0,0,.9))" }}>{name}</div>
        </div>
      ))}
      <div style={{ display: "flex", position: "absolute", left: 0, top: 0, width: 1200, height: 150, justifyContent: "center", paddingTop: 28, backgroundImage: "linear-gradient(rgba(0,0,0,.75), rgba(0,0,0,0))" }}><Logo size={46} /></div>
      <div style={{ display: "flex", position: "absolute", left: 525, top: 255, width: 150, height: 150, borderRadius: 75, background: "#ff3d7f", alignItems: "center", justifyContent: "center", fontSize: 62 }}>VS</div>
    </div>
  ), [1200, 630], [...both.map((w) => w.pic), LOGO]));
}

/** Somebody, big. */
export async function personCard(who: Who | undefined, req: Request, env: Env, ctx: ExecutionContext) {
  if (!who) return new Response("Not found", { status: 404 });
  return kept(req, ctx, "", () => render(env, (
    <div style={{ display: "flex", width: 1200, height: 630 }}>
      <Photo pic={who.pic} w={600} h={630} />
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 600, padding: "44px 48px" }}>
        <Logo size={46} />
        <div style={{ display: "flex", fontSize: Math.min(110, 900 / Math.max(6, Math.max(...who.name.split(" ").map((x) => x.length)))), lineHeight: 1 }}>{who.name}</div>
        <div style={{ display: "flex", fontSize: 34, opacity: 0.8 }}>{`${HOME}/who/${who.slug}`}</div>
      </div>
    </div>
  ), [1200, 630], [who.pic, LOGO]));
}

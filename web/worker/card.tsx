import { ImageResponse } from "takumi-js/response";
import type { ReactNode } from "react";
import { FATE, type Outcome, type Shared, TIERS, gameOf } from "../lib/games.ts";
import type { PhotoSet, Pic, Shot } from "../lib/types.ts";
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
  const key = `${origin}${pathname}?${new URLSearchParams({ look: "2", says })}`;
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

const Photo = ({ pic, w, h, r = 0, label, color, name }: { pic: Pic; w: number; h: number; r?: number; label?: string; color?: string; name?: number }) => (
  <div style={{ display: "flex", position: "relative", width: w, height: h, borderRadius: r, overflow: "hidden", background: "#000", flexShrink: 0 }}>
    <img src={pic.src} width={w} height={h} style={{ width: w, height: h, objectFit: pic.wide ? "contain" : "cover", objectPosition: pic.wide ? "50% 50%" : (pic.at ?? "50% 25%") }} />
    {!!name && !!pic.name && <div style={{ display: "flex", position: "absolute", left: 0, right: 0, bottom: 0, padding: `${name * 2}px 8px ${name * 0.5}px`, justifyContent: "center", textAlign: "center", fontSize: name, lineHeight: 1.05, backgroundImage: "linear-gradient(rgba(0,0,0,0), rgba(0,0,0,.85))" }}>{pic.name}</div>}
    {label && <div style={{ display: "flex", position: "absolute", left: 12, top: 12, padding: "4px 20px 6px", borderRadius: 40, background: color ?? "rgba(0,0,0,.7)", color: color === "#ffc53d" ? "#20253a" : "#fff", fontSize: 34 }}>{label}</div>}
  </div>
);

/** The label of one part of an outcome. */
const labelOf = (r: Shared, value: number) => { const m = gameOf(r.game)!.means; return m === "price" ? `$${value}` : m === "streak" ? `${value} in a row` : m === "fate" ? FATE[value].label : `${value}`; };

/** Photos in rows that fill the width. */
const Grid = ({ r, o, across, w, h, gap = 12 }: { r: Shared; o: Outcome; across: number; w: number; h: number; gap?: number }) => {
  const rows = Array.from({ length: Math.ceil(o.length / across) }, (_, k) => o.slice(k * across, (k + 1) * across));
  const tall = (h - gap * (rows.length - 1)) / rows.length;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap, width: w, height: h }}>
      {rows.map((row, y) => <div key={y} style={{ display: "flex", gap }}>{row.map(([k, v]) => {
        const m = gameOf(r.game)!.means;
        return <Photo key={k} pic={r.set.pics[k]} w={(w - gap * (row.length - 1)) / row.length} h={tall} r={24} name={across > 3 ? 24 : 34} label={labelOf(r, v)} color={m === "fate" ? FATE[v].color : m === "price" ? "#1f9d55" : undefined} />;
      })}</div>)}
    </div>
  );
};

const Tiers = ({ r, w, h }: { r: Shared; w: number; h: number }) => {
  const tall = (h - 4 * 12) / 5;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, width: w }}>
      {TIERS.map(([name, color], t) => {
        const all = r.outcome.filter(([, v]) => v === t);
        const each = Math.min(tall * (all.some(([k]) => r.set.pics[k].wide) ? 1.4 : 0.8), (w - tall * 0.8 - 8 * all.length) / Math.max(1, all.length));
        return (
          <div key={name} style={{ display: "flex", height: tall, background: "#1d1e26", borderRadius: 24, overflow: "hidden", gap: 8 }}>
            <div style={{ display: "flex", width: tall * 0.7, height: tall, background: color, color: "#20253a", alignItems: "center", justifyContent: "center", fontSize: tall * 0.5 }}>{name}</div>
            {all.map(([k]) => <Photo key={k} pic={r.set.pics[k]} w={each} h={tall} />)}
          </div>
        );
      })}
    </div>
  );
};

/** What people post. 1080x1920 for stories, or with c=og 1200x630 for link previews. */
export async function resultCard(r: Shared | null, req: Request, env: Env, ctx: ExecutionContext) {
  if (!r) return new Response("Not found", { status: 404 });
  const { host, searchParams } = new URL(req.url);
  const og = searchParams.get("c") === "og";
  const [W, H] = og ? [1200, 630] : [1080, 1920];
  return kept(req, ctx, `${og}${r.name}`, async () => {
    const g = gameOf(r.game)!;
    const winner = r.set.pics[r.outcome[0][0]];
    const who = r.name === "Guest" ? "My" : `${r.name}'s`;
    const foot = <div style={{ display: "flex", width: "100%", justifyContent: "space-between", alignItems: "center", fontSize: 40 }}><div style={{ display: "flex", background: "#ff3d7f", padding: "16px 40px 20px", borderRadius: 50 }}>Yours?</div><div style={{ display: "flex", opacity: 0.8 }}>{host}</div></div>;
    if (g.means === "place" || g.means === "streak") {
      const rest = r.outcome.slice(1, r.game === "rank" ? 6 : 4);
      const big = Math.min(og ? 84 : 150, ((og ? 520 : 960) / Math.max(5, winner.name.length)) * 1.7);
      const text = (
        <div style={{ display: "flex", flexDirection: "column", alignItems: og ? "flex-start" : "center", gap: 6 }}>
          <div style={{ display: "flex", fontSize: og ? 34 : 50, color: "#ffc53d" }}>{g.means === "streak" ? `${who} king of the hill` : r.game === "last" ? "Last one standing" : `${who} number one`}</div>
          {winner.name && <div style={{ display: "flex", fontSize: big, lineHeight: 1.02, textAlign: og ? "left" : "center" }}>{winner.name}</div>}
        </div>
      );
      if (og) return render(env, (
        <div style={{ display: "flex", width: W, height: H }}>
          <Photo pic={winner} w={580} h={H} />
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1, padding: "44px 40px" }}>
            {text}
            <Grid r={r} o={rest.slice(0, 3)} across={3} w={540} h={230} />
            <div style={{ display: "flex", fontSize: 30, opacity: 0.8 }}>{`${g.name} · ${host}`}</div>
          </div>
        </div>
      ), [W, H], [winner, ...rest.map(([k]) => r.set.pics[k])]);
      return render(env, (
        <div style={{ display: "flex", width: W, height: H, position: "relative" }}>
          <div style={{ display: "flex", position: "absolute", left: 0, top: 0 }}><Photo pic={winner} w={W} h={winner.wide ? 1150 : 1500} /></div>
          <div style={{ display: "flex", position: "absolute", left: 0, top: 0, width: W, height: H, flexDirection: "column", justifyContent: "flex-end", alignItems: "center", padding: "0 50px 70px", gap: 40, backgroundImage: "linear-gradient(rgba(12,12,16,.55) 0%, rgba(12,12,16,0) 12%, rgba(12,12,16,0) 42%, rgba(12,12,16,1) 70%)" }}>
            {text}
            <Grid r={r} o={rest} across={rest.length} w={980} h={330} />
            {foot}
          </div>
          <div style={{ display: "flex", position: "absolute", left: 0, right: 0, top: 60, justifyContent: "center", fontSize: 44 }}>{`${g.name}: ${r.set.title}`}</div>
        </div>
      ), [W, H], [winner, ...rest.map(([k]) => r.set.pics[k])]);
    }
    const title = r.game === "fmk" ? "Fuck, Marry, Kill" : r.game === "team" ? `${who} $15 team` : `${who} tier list`;
    const [w, h] = og ? [1120, 470] : [980, 1400];
    const n = r.outcome.length;
    const across = r.game === "fmk" ? (og ? Math.min(6, n) : 3) : og ? Math.min(6, Math.max(3, Math.ceil(n / 2))) : n > 9 ? 4 : n > 4 ? 3 : n > 1 ? 2 : 1;
    const shown = r.game === "fmk" && og ? r.outcome.slice(0, 6) : r.outcome;
    return render(env, (
      <div style={{ display: "flex", flexDirection: "column", width: W, height: H, alignItems: "center", justifyContent: "space-between", padding: og ? "30px 40px 24px" : "80px 50px 70px" }}>
        <div style={{ display: "flex", width: w, justifyContent: og ? "space-between" : "center", alignItems: "center", fontSize: og ? 54 : 92 }}>{title}{og && <div style={{ display: "flex", fontSize: 28, opacity: 0.8 }}>{host}</div>}</div>
        {r.game === "mini" ? <Tiers r={r} w={w} h={h} /> : <Grid r={r} o={shown} across={across} w={w} h={h} />}
        {!og && foot}
      </div>
    ), [W, H], shown.map(([k]) => r.set.pics[k]));
  });
}

/** Four from the set, side by side. */
export async function setCard(set: PhotoSet | null, req: Request, env: Env, ctx: ExecutionContext) {
  if (!set) return new Response("Not found", { status: 404 });
  const four = set.pics.slice(0, 4);
  return kept(req, ctx, set.title, () => render(env, (
    <div style={{ display: "flex", position: "relative", width: 1200, height: 630 }}>
      {four.map((p, k) => <Photo key={k} pic={p} w={300} h={630} />)}
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", position: "absolute", left: 0, top: 0, width: 1200, height: 630, padding: "0 40px 44px", backgroundImage: "linear-gradient(rgba(0,0,0,0) 40%, rgba(0,0,0,.9))" }}>
        <div style={{ display: "flex", fontSize: Math.min(110, 1900 / Math.max(6, set.title.length)), lineHeight: 1.05, textAlign: "center" }}>{set.title}</div>
        <div style={{ display: "flex", fontSize: 36, opacity: 0.85 }}>{new URL(req.url).host}</div>
      </div>
    </div>
  ), [1200, 630], four));
}

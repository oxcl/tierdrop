import { type ReactNode, useState } from "react";
import { api } from "@/lib/api";
import { FATE, type GameId, type Outcome, type Shared, TIERS, alike, gameOf } from "@/lib/games";
import { useSite } from "@/lib/router";
import { play } from "@/lib/sound";
import type { Pic, PhotoSet } from "@/lib/types";
import { Photo, Photos } from "./photo";

export const Winner = ({ pic, title, children }: { pic: Pic; title: string; children?: ReactNode }) => (
  <div className="a-win"><Photos pic={{ ...pic, name: "" }} /><div><small>{title}</small><h1>{pic.name}</h1>{children}</div></div>
);
const Strip = ({ rows }: { rows: { label: ReactNode; pic: Pic; color?: string; crowd?: ReactNode }[] }) => (
  <ul className="a-strip">{rows.map((r, k) => <li key={k}><Photo pic={r.pic} /><i style={{ background: r.color }}>{r.label}</i>{r.crowd && <u>{r.crowd}</u>}</li>)}</ul>
);

/** How two people who got the same photos compare, in one line. */
function versus(game: GameId, set: PhotoSet, mine: Outcome, vs: Shared): string {
  const them = vs.name === "Guest" ? "Your friend" : vs.name;
  if (game === "knockout" || game === "king") return mine[0][0] === vs.outcome[0][0] ? `${them} picked the same one!` : `${them} picked ${set.pics[vs.outcome[0][0]].name || "someone else"}`;
  const same = alike(game, mine, vs.outcome);
  return `${same}% the same as ${vs.name === "Guest" ? "your friend" : vs.name}${same === 100 ? ". Scary." : same < 35 ? ". Who's wrong?" : ""}`;
}

/** The end of any game. Also what others see when they open a shared one, and then `name` says whose it is. */
export function Ending({ game, set, outcome, crowd, name, vs }: { game: GameId; set: PhotoSet; outcome: Outcome; crowd?: Shared["crowd"]; name?: string; vs?: Shared }) {
  const g = gameOf(game)!;
  const whose = name === undefined ? "My" : name === "Guest" ? "Someone's" : `${name}'s`;
  const pct = (k: number) => (crowd?.[k] == null ? null : `${crowd[k]}%`);
  const against = vs && <p className="a-versus">{versus(game, set, outcome, vs)}</p>;
  const row = ([k, v]: [number, number], at: number) => ({ pic: set.pics[k], label: g.means === "price" ? `$${v}` : g.means === "fate" ? FATE[v].label : g.means === "streak" ? `${v} in a row` : v, color: g.means === "fate" ? FATE[v].color : g.means === "price" ? "#1f9d55" : undefined, crowd: pct(at) });
  if (g.means === "place" || g.means === "streak") {
    const title = game === "king" ? `${name === undefined ? "Still" : whose} ${name === undefined ? "on the throne" : "king"}, ${outcome[0][1]} in a row` : game === "last" ? "Last one standing" : name === undefined ? (game === "rank" ? "Your number one" : "Your winner") : `${whose} ${game === "rank" ? "number one" : "winner"}`;
    return (
      <Winner pic={set.pics[outcome[0][0]]} title={title}>
        {against ?? (crowd?.[0] != null && <p className="a-versus">{crowd[0] < 10 ? `Hot take! Only ${crowd[0]}% end up here` : `${crowd[0]}% end up with the same one`}</p>)}
        <Strip rows={outcome.slice(1).map((o, k) => ({ ...row(o, k + 1), label: game === "knockout" && k > 0 ? "3–4" : row(o, k + 1).label }))} />
      </Winner>
    );
  }
  const some = crowd?.some((x) => x !== null);
  if (game === "mini") return (
    <div className="a-sum">
      <h1>{name === undefined ? "Fight me" : `${whose} tier list`}</h1>{against}
      <div className="a-tiers">{TIERS.map(([tier, color], t) => <div key={tier}><b className="a-tier" style={{ background: color }}>{tier}</b>{outcome.map(([k, v], at) => v === t && <span key={k} className="a-card"><Photo pic={set.pics[k]} />{pct(at) && <u>{pct(at)}</u>}</span>)}</div>)}</div>
      {some && <p className="hint">The numbers: how many put them in the same tier</p>}
    </div>
  );
  if (game === "team") {
    const left = 15 - outcome.reduce((sum, [, v]) => sum + v, 0);
    return <div className="a-sum"><h1>{whose} $15 team</h1>{against}<Strip rows={outcome.map(row)} /><p className="hint">{some ? "The numbers: how many picked them too" : left > 0 ? `$${left} left over. Interesting.` : ""}</p></div>;
  }
  return <div className="a-sum"><h1>{name === undefined ? "No regrets?" : `${whose} choices`}</h1>{against}{Array.from({ length: outcome.length / 3 }, (_, r) => <Strip key={r} rows={outcome.slice(r * 3, r * 3 + 3).map((o, k) => row(o, r * 3 + k))} />)}{some && <p className="hint">The numbers: how many did the same</p>}</div>;
}

/** Sends the link along, or its picture. The first time it asks for a name, so friends know whose it is. */
export function Share({ result }: { result: Shared }) {
  const { origin } = useSite();
  const [note, setNote] = useState("");
  const [asking, setAsking] = useState(false);
  const [name, setName] = useState(result.name);
  const url = `${origin}/r/${result.id}`;
  const say = (s: string) => { setNote(s); setTimeout(() => setNote(""), 1800); };
  const link = async () => {
    const text = `${gameOf(result.game)!.name}: ${result.set.title}. What would you pick?`;
    if (navigator.share) return void navigator.share({ title: "Tierdrop", text, url }).catch(() => {});
    await navigator.clipboard.writeText(url).then(() => say("Link copied"), () => prompt("Copy this link", url));
  };
  const picture = async () => {
    say("One moment…");
    try {
      const res = await fetch(`/r/${result.id}/card`);
      if (!res.ok) throw 0;
      const file = new File([await res.blob()], "tierdrop.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) return void (await navigator.share({ files: [file], text: url }).catch(() => {}));
      const href = URL.createObjectURL(file);
      Object.assign(document.createElement("a"), { href, download: file.name }).click();
      setTimeout(() => URL.revokeObjectURL(href), 10_000);
      say("Saved");
    } catch { say("That didn't work. Try again."); }
  };
  if (asking) return (
    <form className="a-name" onSubmit={(e) => {
      e.preventDefault();
      setAsking(false);
      const want = String(new FormData(e.currentTarget).get("name")).trim();
      setName(want || "Someone");
      if (want) api("/me", "PATCH", { name: want }).catch(() => {});
      void link();
    }}><input name="name" maxLength={24} placeholder="Your name" aria-label="Your name" autoComplete="nickname" autoFocus /><button className="a-btn">Share</button></form>
  );
  return <><button className="a-btn" onClick={() => { play("tap"); if (name === "Guest") setAsking(true); else void link(); }}>{note || "Share"}</button><button className="a-btn quiet" onClick={() => void picture()}>Picture</button></>;
}

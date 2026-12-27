import { type ReactNode, useState } from "react";
import { api } from "@/lib/api";
import { FATE, type Shared, TIERS, alike, gameOf } from "@/lib/games";
import { type Round, together } from "@/lib/mix";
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

const whose = (name?: string) => (name === undefined ? "Your" : name === "Guest" ? "Someone's" : `${name}'s`);

/** How one round went. */
function Recap({ set, round: r }: { set: PhotoSet; round: Round & { crowd?: (number | null)[] } }) {
  const g = gameOf(r.game)!;
  const pct = (k: number) => (r.crowd?.[k] == null ? null : `${r.crowd[k]}%`);
  if (g.means === "tier") return <div className="a-tiers">{TIERS.map(([tier, color], t) => <div key={tier}><b className="a-tier" style={{ background: color }}>{tier}</b>{r.outcome.map(([k, v], at) => v === t && <span key={k} className="a-card"><Photo pic={set.pics[k]} />{pct(at) && <u>{pct(at)}</u>}</span>)}</div>)}</div>;
  const rows = r.outcome.map(([k, v], at) => ({
    pic: set.pics[k], crowd: pct(at), color: g.means === "fate" ? FATE[v].color : g.means === "price" ? "#1f9d55" : undefined,
    label: g.means === "price" ? `$${v}` : g.means === "fate" ? FATE[v].label : g.means === "streak" ? `${v} in a row` : r.game === "knockout" && at > 1 ? "3–4" : v,
  }));
  const across = g.means === "fate" ? 3 : rows.length > 5 ? Math.min(5, Math.ceil(rows.length / 2)) : rows.length;
  return <>{Array.from({ length: Math.ceil(rows.length / across) }, (_, y) => <Strip key={y} rows={rows.slice(y * across, (y + 1) * across)} />)}</>;
}

/** The end of a mix: who won, and how it came to that. Others see the same when they open a shared one, and then `name` says whose it is. */
export function Finale({ set, rounds, top, share, name, vs }: { set: PhotoSet; rounds: (Round & { crowd?: (number | null)[] })[]; top: number; share?: number | null; name?: string; vs?: Shared }) {
  const them = vs && (vs.name === "Guest" ? "Your friend" : vs.name);
  const same = vs && together(rounds, vs.rounds);
  return (
    <div className="a-fin">
      <b className="m-title">{set.title}</b>
      <Winner pic={set.pics[top]} title={`${whose(name)} number one`}>
        {vs ? <p className="a-versus">{same}% the same as {vs.name === "Guest" ? "your friend" : vs.name}{same === 100 ? ". Scary." : ""}{vs.best === top ? ` ${same === 100 ? "" : ". Same winner!"}` : ` · ${them} picked ${set.pics[vs.best].name || "someone else"}`}</p>
          : share != null && <p className="a-versus">{share < 10 ? `Hot take! Only ${share}% end up here` : `${share}% end up with the same one`}</p>}
      </Winner>
      <div className="a-recap">
        {rounds.map((r, k) => <section key={k}><h2>{rounds.length > 1 && <small>Round {k + 1}</small>}{gameOf(r.game)!.name}{vs && vs.rounds[k]?.game === r.game && <i>{alike(r.game, r.outcome, vs.rounds[k].outcome)}% the same</i>}</h2><Recap set={set} round={r} /></section>)}
        {rounds.some((r) => r.crowd?.some((x) => x !== null)) && <p className="hint">The numbers: how many people did the same</p>}
      </div>
    </div>
  );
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
    const text = `${result.set.title}: my number one is ${result.set.pics[result.best].name || "in here"}. Yours?`;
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

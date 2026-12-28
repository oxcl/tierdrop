import { type ReactNode, useEffect, useState } from "react";
import { local } from "@/lib/own";
import type { View } from "@/lib/page";
import { Link } from "@/lib/router";
import { type SetCard, toCard } from "@/lib/types";
import { Ad } from "./Ad";
import { Card, about } from "./Card";
import { DuelCard } from "./Duel";
import { Install } from "./Install";
import { Glow, Photo } from "./photo";

const Shelf = ({ title, name, children }: { title: string; /** For its own look on big screens. */ name?: string; children: ReactNode }) => <section className={name}><h2>{title}</h2><div className="h-row">{children}</div></section>;

/** The hottest sets, big. Who's facing whom changes all the time. */
function Hero({ set: s, rank, beat }: { set: SetCard; rank: number; beat: number }) {
  const pairs = Math.floor(s.faces.length / 2);
  const on = (beat + rank) % pairs;
  return (
    <Link className="h-hero" href={`/set/${s.id}`} aria-label={s.title}>
      {[0, 1].map((side) => <span key={side} className={side ? "right" : "left"}>
        {Array.from({ length: pairs }, (_, k) => <Photo key={k} pic={s.faces[k * 2 + side]} className={k === (beat ? on : 0) ? "on" : ""} later={rank > 1 || k > 0} />)}
      </span>)}
      <i>VS</i>
      <span className="h-what"><em>#{rank} trending</em><strong>{s.title}</strong><small>{about(s)}</small><b>Play</b></span>
    </Link>
  );
}

export function Home({ cards, duels }: Extract<View, { kind: "home" }>) {
  const [beat, setBeat] = useState(0);
  const [mine, setMine] = useState<SetCard | null>(null);
  useEffect(() => {
    if (local.set) setMine(toCard(local.set, 0));
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => { if (!document.hidden) setBeat((b) => b + 1); }, 2200);
    return () => clearInterval(t);
  }, []);
  // Sorting keeps the order they came in for sets that are doing equally well.
  const hot = [...cards].sort((a, b) => b.heat - a.heat);
  const popular = [...cards].sort((a, b) => b.plays - a.plays).slice(0, 10);
  const fresh = [...cards].sort((a, b) => b.created - a.created).slice(0, 10);
  const winning = hot.filter((s) => s.top);
  return (
    <main className="arc-menu h-home">
      <Glow pics={hot[0].faces.slice(0, 2)} />
      <h1 className="h-title">Trending</h1>
      <div className="h-heroes">{hot.slice(0, 5).map((s, k) => <Hero key={s.id} set={s} rank={k + 1} beat={beat} />)}</div>
      {mine && <Shelf title="Yours"><Card set={mine} /></Shelf>}
      {winning.length > 0 && <Shelf title="Winning right now" name="d-win">
        {winning.slice(0, 12).map((s) => <Link key={s.id} className="h-win" href={`/set/${s.id}`}><Photo pic={{ ...s.top!, name: "" }} later><i>{s.top!.share}%</i></Photo><strong>{s.top!.name || "This one"}</strong><small>{s.title}</small></Link>)}
      </Shelf>}
      <Shelf title="One or the other" name="d-duels">{duels.map((d) => <DuelCard key={d[0].slug + d[1].slug} sides={d} />)}</Shelf>
      <Shelf title="Popular" name="d-popular">{popular.map((s, k) => <Card key={s.id} set={s} rank={k + 1} turn={1} />)}</Shelf>
      <Link className="h-make" href="/create"><span><strong>Your friends, your crushes, your lunch</strong><small>Add your own photos, send the link, settle it.</small></span><i aria-hidden="true">{[...new Map(hot.map((s) => [s.faces[2].src, s.faces[2]])).values()].slice(0, 5).map((p) => <Photo key={p.src} pic={{ ...p, name: "" }} later />)}</i><b className="a-btn">Create</b></Link>
      <Install />
      <Shelf title="New" name="d-new">{fresh.map((s) => <Card key={s.id} set={s} turn={2} />)}</Shelf>
      <Ad />
      <h2>Everything</h2>
      <div className="h-grid">{hot.map((s) => <Card key={s.id} set={s} />)}</div>
    </main>
  );
}

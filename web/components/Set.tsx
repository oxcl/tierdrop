import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { party } from "@/lib/fx";
import { GAMES, type GameId, type Outcome, type Shared, gameOf } from "@/lib/games";
import { local } from "@/lib/own";
import type { View } from "@/lib/page";
import { Link, useRouter, useSite } from "@/lib/router";
import { buzz, play, wake } from "@/lib/sound";
import { OURS, type PhotoSet, type Pic, ourSet, toCard } from "@/lib/types";
import { Ad } from "./Ad";
import { Card, times } from "./Card";
import { Ending, Share } from "./Ending";
import { PLAY, shuffle } from "./games";
import { Photo, warm } from "./photo";
import { Safety } from "./Safety";
import { newCode } from "./Tug";

type Round = { key: number; game: GameId; pics: Pic[]; vs?: Shared };

/** One set, and everything you can play with it. */
export function SetPage({ set: given, game, vs }: Extract<View, { kind: "set" }>) {
  const router = useRouter();
  const [set, setSet] = useState(given);
  useEffect(() => {
    if (set) return;
    // A reload forgets what was made here.
    if (local.set) setSet(local.set); else router.replace("/create");
  }, []);
  return set ? <Open set={set} game={game} vs={vs} /> : <main className="arc-menu" />;
}

function Open({ set, game, vs }: { set: PhotoSet; game?: string; vs?: Shared }) {
  const [round, setRound] = useState<Round | null>(null);
  const [note, setNote] = useState("");
  const { origin } = useSite();
  const router = useRouter();
  /** Whether going back leads to this page, or away from here. */
  const pushed = useRef(false);
  // Starts loading well before the first game.
  useEffect(() => warm(set.pics), []);
  const mine = set.id === "mine";
  const deal = (g: GameId, other?: Shared) => setRound((old) => ({ key: (old?.key ?? 0) + 1, game: g, pics: other ? other.deal.map((k) => set.pics[k]) : shuffle(set.pics), vs: other }));
  // A link can lead straight into a game. Dealing is random, so it only happens in the browser.
  useEffect(() => { if (game) deal(game as GameId, vs); }, []);
  const start = (g: GameId) => {
    wake(); play("swoosh"); scrollTo(0, 0); deal(g);
    if (!pushed.current) { pushed.current = true; history.pushState(null, "", mine ? "/set/mine" : `/set/${set.id}/${g}`); }
  };
  if (round || game) return round
    ? <Play key={round.key} game={round.game} pics={round.pics} vs={round.vs} set={set} again={() => { play("swoosh"); deal(round.game); }} leave={() => (pushed.current ? history.back() : router.push(`/set/${set.id}`))} />
    : <main className="arc" />;

  const share = async () => {
    const url = `${origin}/set/${set.id}`;
    if (navigator.share) return void navigator.share({ title: set.title, text: `${set.title}: who's your number one?`, url }).catch(() => {});
    await navigator.clipboard.writeText(url).then(() => setNote("Link copied"), () => prompt("Copy this link", url));
  };
  const facts = [set.author && `by ${set.author === "Guest" ? "someone" : set.author}`, mine ? "Only on this device" : `${set.pics.length} in it`, set.plays > 0 && times(set.plays)];
  return (
    <main className="arc-menu">
      <div className="s-head">
        <div><h1>{set.title}</h1><p>{facts.filter(Boolean).join(" · ")}</p></div>
        {mine ? <Link className="a-btn quiet" href="/create">Get a link</Link> : <button className="a-btn quiet" onClick={() => void share()}>Share</button>}
      </div>
      <p className="hint" role="status">{note}</p>
      <div className="s-faces">
        {set.top && <Photo pic={{ ...set.top, more: undefined }} className="first"><i>#1 · {set.top.share}%</i></Photo>}
        {set.pics.filter((p) => p.src !== set.top?.src).map((p) => <Photo key={p.src} pic={p} later />)}
      </div>
      <h2>How do you want to play?</h2>
      <div className="a-games">
        {GAMES.map((g, k) => {
          const short = set.pics.length < g.min;
          return <button key={g.id} disabled={short} onClick={() => start(g.id)}><Photo pic={{ ...set.pics[(k * 2 + 1) % set.pics.length], name: "" }} /><span><b>{g.name}</b><small>{short ? `Needs ${g.min} photos` : g.line}</small></span></button>;
        })}
        {!mine && <button onClick={() => { wake(); play("swoosh"); router.push(`/t/${newCode()}?set=${set.id}`); }}><Photo pic={{ ...set.pics[15 % set.pics.length], name: "" }} /><i>Live</i><span><b>Tug of war</b><small>Every phone's a pair of hands. Tap like mad.</small></span></button>}
      </div>
      <Ad />
      <h2>More to play</h2>
      <div className="h-row">{OURS.filter((s) => s.id !== set.id).slice(0, 8).map((s) => <Card key={s.id} set={toCard(ourSet(s.id)!, 0)} />)}</div>
      {set.authorId && <Safety key={set.id} setId={set.id} authorId={set.authorId} author={set.author!} />}
      {ourSet(set.id) && <details><summary>Photo credits</summary><ul>{OURS.find((s) => s.id === set.id)!.pics.flatMap((p) => [p, ...(p.more ?? [])].map((x) => ({ ...x, name: p.name }))).map((p) => <li key={p.src}><a href={p.page} rel="noreferrer">{p.name}</a>: {p.by}, {p.licence}</li>)}</ul></details>}
    </main>
  );
}

function Play({ game, pics, vs, set, again, leave }: Omit<Round, "key"> & { set: PhotoSet; again: () => void; leave: () => void }) {
  const [over, setOver] = useState<{ outcome: Outcome; deal: number[] } | null>(null);
  const [saved, setSaved] = useState<Shared | null>(null);
  const [failed, setFailed] = useState(false);
  const Game = PLAY[game];
  const save = async (o: { outcome: Outcome; deal: number[] }) => {
    setFailed(false);
    await api<Shared>("/results", "POST", { set: set.id, game, ...o }).then(setSaved, () => setFailed(true));
  };
  return (
    <main className="arc" onPointerDown={wake}>
      <header><button aria-label="Leave" onClick={leave}>✕</button><b>{gameOf(game)!.name}</b></header>
      {!over ? <Game pics={pics} fixed={!!vs} end={(rows, dealt = pics) => {
        const at = new Map(set.pics.map((p, k) => [p.src, k]));
        const o = { outcome: rows.map(([p, v]): [number, number] => [at.get(p.src)!, v]), deal: dealt.map((p) => at.get(p.src)!) };
        setOver(o); party(); buzz([30, 50, 30, 50, 90]);
        if (set.id !== "mine") void save(o);
      }} /> : <>
        <Ending game={game} set={set} outcome={over.outcome} crowd={saved?.crowd} vs={vs} />
        <footer>
          {saved ? <Share result={saved} /> : set.id === "mine" ? <Link className="a-btn" href="/create">Get a link</Link> : <button className="a-btn" disabled={!failed} onClick={() => void save(over)}>{failed ? "Not saved. Try again" : "Share"}</button>}
          <button className="a-btn quiet" onClick={again}>Again</button><button className="a-btn quiet" onClick={leave}>Other games</button>
        </footer>
      </>}
    </main>
  );
}

/** A finished game someone sent around. */
export function ResultPage({ result: r }: { result: Shared }) {
  return (
    <main className="arc">
      <header><Link href="/" aria-label="Home">✕</Link><b>{gameOf(r.game)!.name}: {r.set.title}</b></header>
      <Ending game={r.game} set={r.set} outcome={r.outcome} crowd={r.crowd} name={r.name} />
      <footer><Link className="a-btn" href={`/set/${r.set.id}/${r.game}?vs=${r.id}`}>My turn</Link><Link className="a-btn quiet" href={`/set/${r.set.id}`}>Other games</Link></footer>
    </main>
  );
}

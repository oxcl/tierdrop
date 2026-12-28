import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { party } from "@/lib/fx";
import { type Shared, crowns, gameOf } from "@/lib/games";
import { type Round, best, nextDeal } from "@/lib/mix";
import { slugOf } from "@/lib/names";
import { local } from "@/lib/own";
import type { View } from "@/lib/page";
import { Link, useRouter, useSite } from "@/lib/router";
import { between } from "@/lib/ads";
import { buzz, play, wake } from "@/lib/sound";
import type { Credit, PhotoSet, Pic, SetCard } from "@/lib/types";
import { Ad } from "./Ad";
import { Bar } from "./Bar";
import { Card, times } from "./Card";
import { Finale, Share } from "./Ending";
import { PLAY } from "./games";
import { Glow, Photo, warm } from "./photo";
import { Safety } from "./Safety";
import { newCode } from "./Tug";

/** One set. What it's played with is up to whoever made it, so all there is to do here is play. */
export function SetPage({ set: given, more, play: now, vs }: Extract<View, { kind: "set" }>) {
  const router = useRouter();
  const [set, setSet] = useState(given);
  useEffect(() => {
    if (set) return;
    // A reload forgets what was made here.
    if (local.set) setSet(local.set); else router.replace("/create");
  }, []);
  return set ? <Open set={set} more={more} now={now} vs={vs} /> : <main className="arc-menu" />;
}

function Open({ set, more, now, vs }: { set: PhotoSet; more: SetCard[]; now?: boolean; vs?: Shared }) {
  /** Counts up for every time it's played. 0 is this page. */
  const [game, setGame] = useState(now ? 1 : 0);
  const [note, setNote] = useState("");
  const { origin } = useSite();
  const router = useRouter();
  /** Whether going back leads to this page, or away from here. */
  const pushed = useRef(false);
  // Starts loading well before the first round.
  useEffect(() => warm(set.pics), []);
  const mine = set.id === "mine";
  const start = () => {
    wake(); play("swoosh"); scrollTo(0, 0); setGame((k) => k + 1);
    if (!pushed.current && !now) { pushed.current = true; history.pushState(null, "", mine ? "/set/mine" : `/set/${set.id}/play`); }
  };
  if (game) return <Mix key={game} set={set} vs={vs} again={start} leave={() => (pushed.current ? history.back() : router.push(`/set/${set.id}`))} />;

  const share = async () => {
    const url = `${origin}/set/${set.id}`;
    if (navigator.share) return void navigator.share({ title: set.title, text: `${set.title}: who's your number one?`, url }).catch(() => {});
    await navigator.clipboard.writeText(url).then(() => setNote("Link copied"), () => prompt("Copy this link", url));
  };
  const n = set.mix.length;
  // Ours know who took them.
  const credits = set.pics.flatMap((p) => [p, ...(p.more ?? [])].map((x) => ({ ...(x as Partial<Credit>), src: x.src, name: p.name }))).filter((x) => x.by);
  const facts = [set.author && `by ${set.author === "Guest" ? "someone" : set.author}`, mine ? "Only on this device" : `${set.pics.length} in it`, set.plays > 0 && times(set.plays)];
  return (
    <main className="arc-menu s-page">
      <Glow pics={set.pics.slice(0, 3)} />
      {/* Big screens have room for more of them. Wide photos need the room themselves. */}
      <button className={`s-hero ${set.pics[0].wide ? "" : "many"}`} onClick={start} aria-label="Play">
        <span className="h-pair">{set.pics.slice(0, 5).map((p, k) => <Photo key={k} pic={{ ...p, name: "" }} later={k > 2} />)}</span>
        <span className="s-what"><strong>{set.title}</strong><small>{facts.filter(Boolean).join(" · ")}</small><b className="a-btn">Play</b><small>{n === 1 ? gameOf(set.mix[0])!.name : `${n} rounds, a different game every time`}</small></span>
      </button>
      <div className="row">
        {!mine && <button className="a-btn quiet" onClick={() => { wake(); play("swoosh"); router.push(`/t/${newCode()}?set=${set.id}`); }}>Play live</button>}
        {mine ? <Link className="a-btn quiet" href="/create">Edit or get a link</Link> : <button className="a-btn quiet" onClick={() => void share()}>Share</button>}
        <Link className="a-btn quiet" href={`/set/${set.id}/video`}>Video</Link>
      </div>
      <p className="hint" role="status">{note}</p>
      <ol className="s-games">{set.mix.map((id) => <li key={id}><b>{gameOf(id)!.name}</b><small>{gameOf(id)!.line}</small></li>)}</ol>
      <h2>Who's in it</h2>
      <div className="s-faces">
        {[...(set.top ? [{ ...set.top, more: undefined }] : []), ...set.pics.filter((p) => p.src !== set.top?.src)].map((p) => {
          const shown = p.src === set.top?.src ? <Photo pic={p} className="first"><i>#1 · {set.top!.share}%</i></Photo> : <Photo key={p.src} pic={p} later />;
          // Everyone in ours has a page.
          return set.authorId || mine ? <span key={p.src}>{shown}</span> : <Link key={p.src} href={`/who/${slugOf(p.name)}`}>{shown}</Link>;
        })}
      </div>
      <Ad />
      <h2>More to play</h2>
      <div className="h-row d-more">{more.map((s) => <Card key={s.id} set={s} turn={1} />)}</div>
      {set.authorId && <Safety key={set.id} setId={set.id} authorId={set.authorId} author={set.author!} />}
      {credits.length > 0 && <details><summary>Photo credits</summary><ul>{credits.map((p) => <li key={p.src}><a href={p.page} rel="noreferrer">{p.name}</a>: {p.by}, {p.licence}</li>)}</ul></details>}
    </main>
  );
}

/** Says what's next, for as long as it takes to read. A tap skips it. */
function Next({ at, of, name, line, last, pic, go }: { last: boolean; at: number; of: number; name: string; line: string; pic?: Pic; go: () => void }) {
  useEffect(() => { const t = setTimeout(go, at ? 1250 : 1050); return () => clearTimeout(t); }, []);
  return (
    <button className="m-next" onClick={go}>
      {pic && <Photo pic={{ ...pic, name: "", more: undefined }} />}
      <span><small>{of === 1 ? "" : at === of - 1 ? "Last round" : `Round ${at + 1} of ${of}`}</small><strong>{name}</strong><em>{last ? "Your favourites. One winner." : line}</em></span>
    </button>
  );
}

/** Plays a set from the first round to the last. `vs` is somebody else's go at it, and then the rounds are dealt the same. */
function Mix({ set, vs, again, leave }: { set: PhotoSet; vs?: Shared; again: () => void; leave: () => void }) {
  const mix = vs ? vs.rounds.map((r) => r.game) : set.mix;
  const [rounds, setRounds] = useState<Round[]>([]);
  /** Who's up. Dealing is random, so it only happens in the browser. */
  const [deal, setDeal] = useState<number[] | null>(null);
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState<Shared | null>(null);
  const [failed, setFailed] = useState(false);
  const at = rounds.length;
  const over = at === mix.length;
  const deals = (before: Round[]) => vs ? vs.rounds[before.length].deal : nextDeal(mix[before.length], set.pics.length, before, mix.length);
  useEffect(() => { setDeal(deals([])); }, []);
  const save = async (all: Round[]) => {
    setFailed(false);
    await api<Shared>("/results", "POST", { set: set.id, rounds: all }).then(setSaved, () => setFailed(true));
  };
  const { ads } = useSite();
  const router = useRouter();
  const g = gameOf(mix[Math.min(at, mix.length - 1)])!;
  const Game = PLAY[g.id];
  return (
    <main className="arc" onPointerDown={wake}>
      {/* While playing it follows whoever is up, and in the end the winner. */}
      <Glow key={over ? "over" : at} pics={over ? [set.pics[best(rounds)]] : (deal ?? []).slice(0, 3).map((k) => set.pics[k])} />
      <Bar title={!over && ready ? g.name : ""} leave={() => (over ? between(ads, leave) : leave())} />
      {!over && mix.length > 1 && <div className="m-steps" aria-hidden="true">{mix.map((_, k) => <i key={k} className={k < at ? "done" : k === at ? "on" : ""} />)}</div>}
      {over ? <>
        <Finale set={set} rounds={saved?.rounds ?? rounds} top={best(rounds)} share={saved?.share} vs={vs} />
        <footer>
          {saved ? <Share result={saved} /> : set.id === "mine" ? <Link className="a-btn" href="/create">Get a link</Link> : <button className="a-btn" disabled={!failed} onClick={() => void save(rounds)}>{failed ? "Not saved. Try again" : "Share"}</button>}
          <button className="a-btn quiet" onClick={() => between(ads, again)}>Again</button><Link className="a-btn quiet" href="/" onClick={(e) => { e.preventDefault(); between(ads, () => router.push("/")); }}>More</Link>
        </footer>
      </> : !ready || !deal ? <Next key={at} at={at} of={mix.length} name={g.name} line={g.line} last={at > 0 && at === mix.length - 1 && crowns(g.id)} pic={at ? set.pics[best(rounds)] : set.pics[deal?.[0] ?? 0]} go={() => { play("swoosh"); setReady(true); }} />
        : <Game key={at} pics={deal.map((k) => set.pics[k])} fixed={!!vs} end={(rows, dealt) => {
          const place = new Map(set.pics.map((p, k) => [p.src, k]));
          const all: Round[] = [...rounds, { game: g.id, deal: dealt?.map((p) => place.get(p.src)!) ?? deal, outcome: rows.map(([p, v]): [number, number] => [place.get(p.src)!, v]) }];
          setRounds(all);
          if (all.length < mix.length) { setDeal(deals(all)); setReady(false); return; }
          party(); buzz([30, 50, 30, 50, 90]);
          if (set.id !== "mine") void save(all);
        }} />}
    </main>
  );
}

/** A finished mix someone sent around. */
export function ResultPage({ result: r }: { result: Shared }) {
  return (
    <main className="arc">
      <Glow pics={[r.set.pics[r.best]]} />
      <Bar />
      <Finale set={r.set} rounds={r.rounds} top={r.best} share={r.share} name={r.name} />
      <footer><Link className="a-btn" href={`/set/${r.set.id}/play?vs=${r.id}`}>My turn</Link><Link className="a-btn quiet" href="/">More</Link></footer>
    </main>
  );
}

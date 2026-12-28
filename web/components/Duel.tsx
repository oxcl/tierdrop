import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { GOLD, burst, jolt } from "@/lib/fx";
import { duelPath } from "@/lib/names";
import type { View } from "@/lib/page";
import { Link, useRouter, useSite } from "@/lib/router";
import { buzz, play, wake } from "@/lib/sound";
import type { Credit, Pic, SetCard } from "@/lib/types";
import type { Face } from "@/lib/people";
import type { Votes } from "@/worker/duels";
import { Ad } from "./Ad";
import { Card } from "./Card";
import { Glow, Photo, Photos, warm } from "./photo";

const plain = <T extends Pic>(p: T): T => ({ ...p, name: "" });

/** Two on a shelf, and the way to their page. */
export const DuelCard = ({ sides: [a, b] }: { sides: [Face, Face] }) => (
  <Link className="h-card" href={duelPath(a.slug, b.slug)}>
    <span className="h-pair">{[a, b].map((p) => <Photo key={p.slug} pic={plain(p)} later />)}<i className="d-or">VS</i></span>
    <strong>{a.name} vs {b.name}</strong>
  </Link>
);
const Sets = ({ title, sets }: { title: string; sets: SetCard[] }) => <><h2>{title}</h2><div className="h-row d-more">{sets.map((s) => <Card key={s.id} set={s} turn={1} />)}</div></>;
function Credits({ of }: { of: Pic[] }) {
  const all = of.flatMap((p) => [p, ...(p.more ?? [])].map((x) => ({ ...(x as Partial<Credit>), src: x.src, name: p.name }))).filter((x) => x.by);
  return <details><summary>Photo credits</summary><ul>{all.map((p) => <li key={p.src}><a href={p.page} rel="noreferrer">{p.name}</a>: {p.by}, {p.licence}</li>)}</ul></details>;
}
function useShare(path: string, text: string) {
  const { origin } = useSite();
  const [note, setNote] = useState("");
  return { note, share: async () => {
    const url = origin + path;
    if (navigator.share) return void navigator.share({ title: "ZuzuPick", text, url }).catch(() => {});
    await navigator.clipboard.writeText(url).then(() => setNote("Link copied"), () => prompt("Copy this link", url));
  } };
}

/** Who has won how often in a row, and which pairs were already on. A reload forgets it. */
let reign = { slug: "", n: 0 };
const seen = new Set<string>();

export function DuelPage({ sides, votes: given, facts, sets, next }: Extract<View, { kind: "duel" }>) {
  const router = useRouter();
  const [a, b] = sides;
  const path = duelPath(a.slug, b.slug);
  const [votes, setVotes] = useState<Votes>(given);
  /** Voted just now, and not on an earlier visit. */
  const [fresh, setFresh] = useState(false);
  const [failed, setFailed] = useState(false);
  const { note, share } = useShare(path, `${a.name} or ${b.name}?`);
  const { mine } = votes;
  // The winner stays, and faces someone they haven't yet.
  const to = [mine ?? 0, 1 - (mine ?? 0)].flatMap((k) => next[k].map((p): [Face, Face] => [sides[k], p])).find(([x, y]) => duelPath(x.slug, y.slug) !== path && !seen.has(duelPath(x.slug, y.slug)));
  useEffect(() => { seen.add(path); warm([...sides, ...next[0].slice(0, 2), ...next[1].slice(0, 2)].map((p) => ({ ...p, more: undefined }))); }, []);
  const go = () => { if (to) { play("swoosh"); router.push(duelPath(to[0].slug, to[1].slug)); } };

  const pick = async (k: 0 | 1, el?: Element | null) => {
    if (mine === k) return;
    wake(); play("pick"); buzz(20); burst(GOLD, 1.6); jolt(el);
    const before = votes;
    const n = [votes.a, votes.b];
    if (mine !== null) n[mine]--;
    n[k]++;
    if (mine === null) reign = { slug: sides[k].slug, n: reign.slug === sides[k].slug ? reign.n + 1 : 1 };
    setVotes({ a: n[0], b: n[1], mine: k }); setFresh(true); setFailed(false);
    await api<Votes>("/duels", "POST", { a: a.slug, b: b.slug, pick: sides[k].slug }).then(setVotes, () => { setVotes(before); setFailed(true); });
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") { const k = e.key === "ArrowLeft" ? 0 : 1; void pick(k, document.querySelectorAll(".d-duel button")[k]); }
      else if (e.key === "Enter" && mine !== null && document.activeElement?.tagName !== "A" && document.activeElement?.tagName !== "BUTTON") go();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });

  const all = votes.a + votes.b;
  const pct = all ? Math.round((100 * votes.a) / all) : 50;
  /** Percentages of one or two votes would only be silly. */
  const score = all < 3 ? [votes.a, votes.b] : [`${pct}%`, `${100 - pct}%`];
  return (
    <main className="arc-menu d-page">
      <Glow pics={sides} />
      <h1>{a.name} <i>vs</i> {b.name}</h1>
      <div className={`d-duel ${mine === null ? "" : "voted"} ${fresh ? "fresh" : ""} ${a.wide && b.wide ? "both-wide" : ""}`}>
        {([0, 1] as const).map((k) => (
          <button key={k} className={mine === k ? "won" : ""} aria-pressed={mine === k} aria-label={`Vote for ${sides[k].name}`} onClick={(e) => void pick(k, e.currentTarget)}>
            <Photo pic={{ ...sides[k], more: undefined }}>{mine !== null && <strong>{score[k]}</strong>}{mine === k && reign.slug === sides[k].slug && reign.n > 1 && <em>{reign.n} in a row</em>}</Photo>
          </button>
        ))}
        {mine === null && <i className="d-or">VS</i>}
      </div>
      <p className="hint d-say" role="status">{failed ? "Your vote didn't arrive. Tap again." : mine === null ? (all ? `${all} ${all === 1 ? "vote" : "votes"} so far. Tap yours to see who's winning` : "Nobody has voted yet. Tap yours") : `${all} ${all === 1 ? "vote" : "votes"}`}{note && ` · ${note}`}</p>
      <div className="row d-go">
        {to ? <button className={`a-btn ${mine === null ? "quiet skip" : ""}`} onClick={go}>{mine === null ? "Skip" : `Next: ${to[0].name} vs ${to[1].name}`}</button> : <Link className="a-btn" href={`/set/${sets[0].id}/play`}>Play {sets[0].title}</Link>}
        <button className="a-btn quiet" onClick={() => void share()}>Share</button>
      </div>
      {facts.length > 0 && <><h2>In the games</h2><ul className="d-facts">{facts.map((f) => <li key={f.label}><b className={f.pct[0] > f.pct[1] ? "more" : ""}>{f.pct[0]}%</b><span>{f.label}</span><b className={f.pct[1] > f.pct[0] ? "more" : ""}>{f.pct[1]}%</b></li>)}</ul></>}
      <Ad />
      {sides.map((s, k) => <section key={s.slug}><h2><Link href={`/who/${s.slug}`}>{s.name}</Link> against</h2><div className="h-row d-many">{next[k].filter((p) => p.slug !== sides[1 - k].slug).map((p) => <Link key={p.slug} className="d-face" href={duelPath(s.slug, p.slug)}><Photo pic={p} later /></Link>)}</div></section>)}
      <Sets title="Both are in" sets={sets} />
      <Credits of={sides.map((p) => ({ ...p, more: undefined }))} />
    </main>
  );
}

export function PersonPage({ who, facts, votes, duels, sets }: Extract<View, { kind: "person" }>) {
  const { note, share } = useShare(`/who/${who.slug}`, `${who.name} on ZuzuPick`);
  const first = duels[0]?.face;
  return (
    <main className="arc-menu d-page p-page">
      <Glow pics={[who, ...(who.more ?? [])].slice(0, 3).map((x) => ({ ...x, name: "" }))} />
      <div className="p-top">
        <div className="p-pic"><Photos key={who.slug} pic={plain(who)} /></div>
        <div className="p-what">
          <h1>{who.name}</h1>
          {facts.length > 0 ? <ul className="p-facts">{facts.map((f) => <li key={f.label}><b>{f.pct}%</b><span>{f.label}</span></li>)}</ul> : <p className="hint">Nobody has voted enough yet. Be the first.</p>}
          {votes > 0 && <p className="hint">{votes} {votes === 1 ? "vote" : "votes"} one on one</p>}
          <div className="row">{first && <Link className="a-btn" href={duelPath(who.slug, first.slug)}>{who.name} vs {first.name}</Link>}<button className="a-btn quiet" onClick={() => void share()}>Share</button></div>
          <p className="hint" role="status">{note}</p>
        </div>
      </div>
      <h2>{who.name} against</h2>
      <div className="p-grid">{duels.map(({ face: p, won }) => <Link key={p.slug} className="d-face" href={duelPath(who.slug, p.slug)}><Photo pic={p} later>{won !== null && <i className={won >= 50 ? "good" : ""}>{won >= 50 ? "Wins" : "Loses"} {won}%</i>}</Photo></Link>)}</div>
      <Ad />
      <Sets title={`Play with ${who.name}`} sets={sets} />
      <Credits of={[who]} />
    </main>
  );
}

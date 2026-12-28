import { Fragment, useEffect, useState } from "react";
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
import { Demo, Line, Meter, Numbers, demoed } from "./charts";
import { Asked, From, Text } from "./Text";
import { Glow, Photo, warm } from "./photo";

export const plain = <T extends Pic>(p: T): T => ({ ...p, name: "" });

/** Two on a shelf, and the way to their page. */
export const DuelCard = ({ sides: [a, b] }: { sides: [Face, Face] }) => (
  <Link className="h-card" href={duelPath(a.slug, b.slug)}>
    <span className="h-pair">{[a, b].map((p) => <Photo key={p.slug} pic={plain(p)} later />)}<i className="d-or">VS</i></span>
    <strong>{a.name} vs {b.name}</strong>
  </Link>
);
export const Sets = ({ title, sets }: { title: string; sets: SetCard[] }) => <><h2>{title}</h2><div className="h-row d-more">{sets.map((s) => <Card key={s.id} set={s} turn={1} />)}</div></>;
export function Credits({ of }: { of: Pic[] }) {
  const all = of.flatMap((p) => [p, ...(p.more ?? [])].map((x) => ({ ...(x as Partial<Credit>), src: x.src, name: p.name }))).filter((x) => x.by);
  return <details><summary>Photo credits</summary><ul>{all.map((p) => <li key={p.src}><a href={p.page} rel="noreferrer">{p.name}</a>: {p.by}, {p.licence}</li>)}</ul></details>;
}
export function useShare(path: string, text: string) {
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

export function DuelPage({ sides, votes: given, facts, sets, next, about, post, same, sums, asked, days, common, demo }: Extract<View, { kind: "duel" }>) {
  const router = useRouter();
  const [a, b] = sides;
  const path = duelPath(a.slug, b.slug);
  const [votes, setVotes] = useState<Votes>(given);
  /** Voted just now, and not on an earlier visit. */
  const [fresh, setFresh] = useState(false);
  const [failed, setFailed] = useState(false);
  const { note, share } = useShare(path, `${a.name} or ${b.name}?`);
  const { mine } = votes;
  const at = demoed(demo);
  // The winner stays, and faces someone they haven't yet.
  const to = [mine ?? 0, 1 - (mine ?? 0)].flatMap((k) => next[k].map((p): [Face, Face] => [sides[k], p])).find(([x, y]) => duelPath(x.slug, y.slug) !== path && !seen.has(duelPath(x.slug, y.slug)));
  useEffect(() => { seen.add(path); warm([...sides, ...next[0].slice(0, 2), ...next[1].slice(0, 2)].map((p) => ({ ...p, more: undefined }))); }, []);
  const go = () => { if (to) { play("swoosh"); router.push(at(duelPath(to[0].slug, to[1].slug))); } };

  const pick = async (k: 0 | 1, el?: Element | null) => {
    if (mine === k) return;
    wake(); play("pick"); buzz(20); burst(GOLD, 1.6); jolt(el);
    const before = votes;
    const n = [votes.a, votes.b];
    if (mine !== null) n[mine]--;
    n[k]++;
    if (mine === null) reign = { slug: sides[k].slug, n: reign.slug === sides[k].slug ? reign.n + 1 : 1 };
    setVotes({ a: n[0], b: n[1], mine: k }); setFresh(true); setFailed(false);
    if (!demo) await api<Votes>("/duels", "POST", { a: a.slug, b: b.slug, pick: sides[k].slug }).then(setVotes, () => { setVotes(before); setFailed(true); });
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
      <p className="hint d-say" role="status">{failed ? "Your vote didn't arrive. Tap again." : mine === null ? (all ? `${all.toLocaleString("en-US")} ${all === 1 ? "vote" : "votes"} so far. Tap yours to see who's winning` : "Nobody has voted yet. Tap yours") : `${all.toLocaleString("en-US")} ${all === 1 ? "vote" : "votes"}`}{note && ` · ${note}`}</p>
      <div className="row d-go">
        {to ? <button className={`a-btn ${mine === null ? "quiet skip" : ""}`} onClick={go}>{mine === null ? "Skip" : `Next: ${to[0].name} vs ${to[1].name}`}</button> : <Link className="a-btn" href={`/set/${sets[0].id}/play`}>Play {sets[0].title}</Link>}
        <button className="a-btn quiet" onClick={() => void share()}>Share</button>
      </div>
      {demo && <Demo />}

      <div className="w-cols">
        <article className="w-text">
          <h2>{post?.title ?? `${a.name} or ${b.name}?`}</h2>
          {post ? <><Text>{post.text}</Text><p className="hint">By ZuzuPick, {new Date(post.date).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}</p></> : <>
            {sums.length > 0 && <p>{sums.join(" ")}</p>}
            {sides.map((s, k) => about[k].text && <Fragment key={s.slug}><h3>About {s.name}</h3><Text>{about[k].text.split("\n\n")[0]}</Text><p><Link href={at(`/who/${s.slug}`)}>More about {s.name}</Link></p></Fragment>)}
            <From about={about} />
          </>}
        </article>
        {same.length > 0 && <aside className="w-side"><h2>Side by side</h2><table className="w-same">
          <thead><tr>{sides.map((s, k) => <Fragment key={s.slug}>{k === 1 && <td />}<th scope="col"><Photo pic={plain({ ...s, more: undefined })} later />{s.name}</th></Fragment>)}</tr></thead>
          <tbody>{same.map((r) => <tr key={r.label}><td>{r.both[0]}</td><th scope="row">{r.label}</th><td>{r.both[1]}</td></tr>)}</tbody>
        </table></aside>}
      </div>

      {about.every((x) => x.why) && <section className="w-why">{sides.map((s, k) => <div key={s.slug}><Photo pic={plain({ ...s, more: undefined })} later /><h2>Why {s.name}?</h2><p>{about[k].why}</p><button className={`a-btn ${mine === k ? "" : "quiet"}`} aria-pressed={mine === k} onClick={() => void pick(k as 0 | 1)}>{mine === k ? "Your vote" : `Vote for ${s.name}`}</button></div>)}</section>}

      {(facts.length > 0 || days.length > 0 || common.length > 0) && <Numbers title="What people say">
        {days.length > 0 && <Line title={`Votes for ${a.name}`} note={`Each day of the last 30. Everything above the middle is a win for ${a.name}, below it for ${b.name}.`} days={days} />}
        {facts.length > 0 && <div className="w-box"><h3>In the games</h3><p className="hint">How often each of them ends up there.</p><Meter names={[a.name, b.name]} rows={facts} /></div>}
        {common.length > 0 && <div className="w-box"><h3>Against the same people</h3><p className="hint">How often each of them wins when they face somebody else.</p><Meter names={[a.name, b.name]} rows={common.map((c) => ({ label: c.face.name, pct: c.pct, href: at(`/who/${c.face.slug}`) }))} /></div>}
      </Numbers>}
      <Ad />
      <Asked all={asked} />
      {sides.map((s, k) => <section key={s.slug}><h2><Link href={at(`/who/${s.slug}`)}>{s.name}</Link> against</h2><div className="h-row d-many">{next[k].filter((p) => p.slug !== sides[1 - k].slug).map((p) => <Link key={p.slug} className="d-face" href={at(duelPath(s.slug, p.slug))}><Photo pic={p} later /></Link>)}</div></section>)}
      <Sets title="Both are in" sets={sets} />
      <From about={about} facts />
      <Credits of={sides.map((p) => ({ ...p, more: undefined }))} />
    </main>
  );
}

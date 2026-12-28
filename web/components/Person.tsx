import type { View } from "@/lib/page";
import { duelPath } from "@/lib/names";
import { Link } from "@/lib/router";
import { Ad } from "./Ad";
import { Bars, Demo, Line, Numbers, Tiers, demoed } from "./charts";
import { Credits, Sets, plain, useShare } from "./Duel";
import { Asked, From, Text } from "./Text";
import { Glow, Photo, Photos } from "./photo";

export function PersonPage({ who, facts, votes, duels, sets, about, asked, ranks, tiers, days, demo }: Extract<View, { kind: "person" }>) {
  const { note, share } = useShare(`/who/${who.slug}`, `${who.name} on ZuzuPick`);
  const { name } = who;
  const at = demoed(demo);
  const first = duels[0]?.face;
  const met = duels.filter((d) => d.won !== null) as { face: typeof first; won: number }[];
  const [best, worst] = [[...met].sort((x, y) => y.won - x.won), [...met].sort((x, y) => x.won - y.won)];
  const quick = about.rows.filter((r) => ["Age", "From", "Height", "Group", "Team", "Played by", "Made by", "Comes from", "Country", "Status"].includes(r.label)).slice(0, 3);
  const tiles = [...ranks.map((r) => ({ big: `#${r.rows.findIndex((x) => x.slug === who.slug) + 1}`, small: `of ${r.of} in ${r.title}` })).slice(0, 2), ...facts.map((f) => ({ big: `${f.pct}%`, small: f.label }))].slice(0, 6);
  return (
    <main className="arc-menu d-page p-page">
      <Glow pics={[who, ...(who.more ?? [])].slice(0, 3).map((x) => ({ ...x, name: "" }))} />
      <div className={`p-top ${who.wide ? "flat" : ""}`}>
        <div className="p-pic"><Photos key={who.slug} pic={plain(who)} /></div>
        <div className="p-what">
          <h1>{name}</h1>
          {about.is && <p className="p-is">{about.is}</p>}
          {quick.length > 0 && <ul className="p-quick">{quick.map((r) => <li key={r.label}><small>{r.label}</small>{r.value}</li>)}</ul>}
          {tiles.length > 0 && <ul className="p-facts">{tiles.map((t) => <li key={t.small}><b>{t.big}</b><span>{t.small}</span></li>)}</ul>}
          {votes > 0 && <p className="hint">{votes.toLocaleString("en-US")} {votes === 1 ? "vote" : "votes"} one on one</p>}
          <div className="row">{first && <Link className="a-btn" href={at(duelPath(who.slug, first.slug))}>{name} vs {first.name}</Link>}<button className="a-btn quiet" onClick={() => void share()}>Share</button></div>
          <p className="hint" role="status">{note}</p>
        </div>
      </div>
      {demo && <Demo />}

      {(about.text || about.rows.length > 0) && <div className="w-cols">
        <article className="w-text"><h2>About {name}</h2><Text>{about.text}</Text><From about={[about]} /></article>
        <aside className="w-side">
          <h2>At a glance</h2>
          <dl>{about.rows.map((r) => <div key={r.label}><dt>{r.label}</dt><dd>{r.value}</dd></div>)}</dl>
          {about.known.length > 0 && <><h3>Known for</h3><ul className="w-known">{about.known.map((k) => <li key={k}>{k}</li>)}</ul></>}
        </aside>
      </div>}

      {ranks.length + days.length > 0 || tiers || met.length > 3 ? <Numbers title={`${name} in numbers`}>
        {days.length > 0 && <Line title="Wins, day by day" note="The last 30 days, in every one against one. Above the middle means winning more than losing." days={days} />}
        {ranks.length > 0 && <Bars key={who.slug} ranks={ranks} who={who.slug} name={name} to={at} />}
        {met.length > 3 && <div className="w-box"><h3>Best and worst</h3><p className="hint">Who {name} beats most often, and who&apos;s a problem.</p>
          <ul className="w-ends">{[["Beats", best[0]], ["Beats", best[1]], ["Loses to", worst[1]], ["Loses to", worst[0]]].map(([what, d]) => { const { face, won } = d as (typeof met)[number]; return <li key={what + face.slug}><Link href={at(duelPath(who.slug, face.slug))}><Photo pic={{ ...face, name: "" }} later /><span><small>{won === 50 ? "Even with" : won > 50 ? "Beats" : "Loses to"}</small>{face.name}</span><b>{won}%<small>wins</small></b></Link></li>; })}</ul></div>}
        {tiers && <Tiers name={name} pct={tiers} />}
      </Numbers> : <section className="w-none"><h2>{name} in numbers</h2><p>Rankings, tier lists and wins day by day show up here as soon as enough people have voted. These count:</p>
        <div className="row">{duels.slice(0, 3).map((d) => <Link key={d.face.slug} className="a-btn quiet" href={duelPath(who.slug, d.face.slug)}>vs {d.face.name}</Link>)}</div></section>}

      <h2>{name} against</h2>
      <div className="p-grid">{duels.map(({ face: p, won }) => <Link key={p.slug} className="d-face" href={at(duelPath(who.slug, p.slug))}><Photo pic={p} later>{won !== null && <i className={won >= 50 ? "good" : ""}>Wins {won}%</i>}</Photo></Link>)}</div>
      <Ad />
      <Asked all={asked} />
      <Sets title={`Play with ${name}`} sets={sets} />
      <From about={[about]} facts />
      <Credits of={[who]} />
    </main>
  );
}

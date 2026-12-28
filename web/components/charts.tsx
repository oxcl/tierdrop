import { type PointerEvent, type ReactNode, useState } from "react";
import { TIERS } from "@/lib/games";
import { Link } from "@/lib/router";
import type { Day, Ranking } from "@/worker/duels";
import { Photo } from "./photo";

/** On an example page every link leads to another example page. */
export const demoed = (demo?: boolean) => (path: string) => (demo ? `${path}?demo=1` : path);
export const Demo = () => <p className="w-demo" role="note"><b>Example numbers.</b> Every vote and percentage on this page is made up, to show what it looks like once people have voted.</p>;

export const Numbers = ({ title, children }: { title: string; children: ReactNode }) => <section><h2>{title}</h2><div className="w-grid">{children}</div></section>;

const date = (day: number) => new Date(day * 86_400_000).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** One line over the last days, in percent, with the middle marked. */
export function Line({ title, note, days }: { title: string; note: string; days: Day[] }) {
  const [on, setOn] = useState<number | null>(null);
  const first = days[0].day, span = days.at(-1)!.day - first || 1;
  // As much room as the line needs, but always with the middle in it.
  const low = Math.max(0, Math.floor((Math.min(50, ...days.map((d) => d.pct)) - 4) / 10) * 10), high = Math.min(100, Math.ceil((Math.max(50, ...days.map((d) => d.pct)) + 4) / 10) * 10);
  const x = (d: Day) => (100 * (d.day - first)) / span, y = (n: number) => (100 * (high - n)) / (high - low);
  const near = (e: PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect(), at = first + (span * (e.clientX - box.left)) / box.width;
    setOn(days.reduce((best, d, k) => (Math.abs(d.day - at) < Math.abs(days[best].day - at) ? k : best), 0));
  };
  const d = days[on ?? days.length - 1];
  const path = days.map((p, k) => `${k ? "L" : "M"}${x(p)} ${y(p.pct)}`).join("");
  return (
    <div className="w-box w-line">
      <h3>{title}</h3><p className="hint">{note}</p>
      <div className="l-plot" onPointerMove={near} onPointerDown={near} onPointerLeave={() => setOn(null)}>
        {[...new Set([high, 50, low])].map((n) => <i key={n} className={n === 50 ? "mid" : ""} style={{ top: `${y(n)}%` }}><small>{n}%</small></i>)}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d={`${path}L100 100L0 100Z`} className="under" /><path d={path} /></svg>
        {on !== null && <u style={{ left: `${x(d)}%` }} />}
        <b style={{ left: `${x(d)}%`, top: `${y(d.pct)}%` }} />
        <span className="l-tip" style={{ left: `clamp(56px, ${x(d)}%, calc(100% - 56px))`, top: `${y(d.pct)}%` }}><strong>{d.pct}%</strong>{on !== null && <small>{date(d.day)} · {d.n} {d.n === 1 ? "vote" : "votes"}</small>}</span>
      </div>
      <p className="l-days"><span>{date(first)}</span><span>{date(days.at(-1)!.day)}</span></p>
      <details><summary>As a table</summary><table><thead><tr><th>Day</th><th>Share</th><th>Votes</th></tr></thead><tbody>{days.map((p) => <tr key={p.day}><td>{date(p.day)}</td><td>{p.pct}%</td><td>{p.n}</td></tr>)}</tbody></table></details>
    </div>
  );
}

/** Everyone in a set, longest bar first, with one of them lit up. Whoever is in several sets has a button for each. Shows the ones around that one, until asked for all. */
export function Bars({ ranks, who, name, to }: { ranks: Ranking[]; who: string; name: string; to: (path: string) => string }) {
  const [all, setAll] = useState(false);
  const [set, setSet] = useState(0);
  const rank = ranks[set];
  const at = rank.rows.findIndex((r) => r.slug === who);
  const from = all ? 0 : Math.max(0, Math.min(at - 4, rank.rows.length - 9));
  const shown = all ? rank.rows : rank.rows.slice(from, from + 9);
  return (
    <div className="w-box w-tall">
      {ranks.length > 1 && <div className="w-sets">{ranks.map((r, k) => <button key={r.id} aria-pressed={k === set} onClick={() => setSet(k)}>{r.title}</button>)}</div>}
      <h3>#{at + 1} of {rank.of} in <Link href={`/set/${rank.id}`}>{rank.title}</Link></h3><p className="hint">How often everyone wins against the others.</p>
      <ol className="w-bars">{shown.map((r, k) => (
        <li key={r.slug} className={r.slug === who ? "me" : ""}><i>{from + k + 1}</i><Photo pic={{ ...r, name: "" }} later /><Link href={to(`/who/${r.slug}`)}>{r.name}</Link><span><u style={{ width: `${r.pct}%` }} /></span><b>{r.pct}%</b></li>
      ))}</ol>
      {rank.rows.length > 9 && <button className="w-all" aria-expanded={all} onClick={() => setAll(!all)}>{all ? `Only around ${name}` : `Show all ${rank.rows.length}`}</button>}
    </div>
  );
}

/** Where people put somebody in the mini tier list. */
export const Tiers = ({ name, pct }: { name: string; pct: number[] }) => (
  <div className="w-box"><h3>In tier lists</h3><p className="hint">Where people put {name}.</p>
    <ul className="w-tiers">{TIERS.map(([t, color], k) => <li key={t}><b>{pct[k]}%</b><span><u style={{ height: `${(100 * pct[k]) / Math.max(...pct, 1)}%`, background: color }} /></span><i>{t}</i></li>)}</ul>
  </div>
);

/** The same thing about two of them, growing out of the middle. */
export const Meter = ({ names, rows }: { names: [string, string]; rows: { label: string; pct: [number, number]; href?: string }[] }) => (
  <><p className="w-names"><span><i />{names[0]}</span><span>{names[1]}<i /></span></p>
    <ul className="w-meter">{rows.map((r) => <li key={r.label}>
      <b className={r.pct[0] > r.pct[1] ? "more" : ""}>{r.pct[0]}%</b><span>{r.href ? <Link href={r.href}>{r.label}</Link> : r.label}</span><b className={r.pct[1] > r.pct[0] ? "more" : ""}>{r.pct[1]}%</b>
      <s><u style={{ width: `${r.pct[0]}%` }} /></s><s><u style={{ width: `${r.pct[1]}%` }} /></s>
    </li>)}</ul></>
);

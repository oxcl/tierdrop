import type { ReactNode } from "react";
import type { About } from "@/lib/about";
import { Link } from "@/lib/router";

/** **bold**, *italic* and [a link](/who/zendaya). */
const inline = (s: string): ReactNode[] => s.split(/(\*\*.+?\*\*|\*.+?\*|\[.+?\]\(.+?\))/).map((x, k) => {
  const link = x.match(/^\[(.+?)\]\((.+?)\)$/);
  if (link) return <Link key={k} href={link[2]}>{link[1]}</Link>;
  if (x.startsWith("**") && x.length > 4) return <strong key={k}>{x.slice(2, -2)}</strong>;
  return x.startsWith("*") && x.length > 2 ? <em key={k}>{x.slice(1, -1)}</em> : x;
});

/** What's in content/, as a page: paragraphs with ## headings in between. */
export const Text = ({ children }: { children: string }) => <>{children.split(/\n+/).filter(Boolean).map((p, k) => (p.startsWith("## ") ? <h3 key={k}>{p.slice(3)}</h3> : <p key={k}>{inline(p)}</p>))}</>;

export const Asked = ({ all }: { all: { q: string; a: string }[] }) => (all.length ? <section className="w-asked"><h2>People ask</h2>{all.map(({ q, a }) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</section> : null);

/** Where a text or the facts are from. Wikipedia wants to be named, and so does its licence. */
export function From({ about, facts }: { about: About[]; facts?: boolean }) {
  const all = about.flatMap((x) => (x.source && (facts || !x.source.ours) ? [x.source] : []));
  if (!all.length) return null;
  const links = all.map((s, k) => <span key={s.url}>{k > 0 && " and "}<a href={s.url} rel="noreferrer">{decodeURIComponent(s.url.split("/wiki/")[1]).replace(/_/g, " ")}</a></span>);
  return <p className="hint w-from">{facts ? <>Facts from <a href="https://www.wikidata.org" rel="noreferrer">Wikidata</a> and Wikipedia ({links}).</> : <>Text from Wikipedia: {links}, <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="license noreferrer">CC BY-SA 4.0</a>, shortened.</>}</p>;
}

import Link from "next/link";
import { Ad } from "@/components/Ad";
import { Drip, ListGrid } from "@/components/bits";
import { Daily } from "@/components/Daily";
import { PartyBar } from "@/components/JoinParty";
import { viewer } from "@/lib/server";
import { getDaily, listLists } from "@/lib/store";

export default async function Home({ searchParams }: { searchParams: Promise<{ q?: string; sort?: string; page?: string }> }) {
  const { q = "", sort = "hot", page = "0" } = await searchParams;
  const me = await viewer();
  const front = !q && page === "0";
  const [{ lists, more }, daily] = await Promise.all([listLists({ search: String(q), sort, page: Number(page), viewer: me }), front ? getDaily(me) : null]);
  const to = (p: Record<string, string>) => `/?${new URLSearchParams({ ...(q && { q: String(q) }), sort, ...p })}`;
  return (
    <main className="page">
      {daily ? <Daily daily={daily} /> : front && (
        <header className="hello"><Drip size={140} crown /><div><h1>Tier lists you play</h1><p>Quick games in, your ranking out. Then find out who disagrees.</p></div></header>
      )}
      {front && <PartyBar listId={(daily?.list ?? lists[0])?.id} name={me?.name} />}
      <div className="filters">
        <nav aria-label="Sort"><Link href={to({ sort: "hot" })} aria-current={sort !== "new"}>Hot</Link><Link href={to({ sort: "new" })} aria-current={sort === "new"}>New</Link></nav>
        <form role="search"><input name="q" defaultValue={q} placeholder="Search lists" aria-label="Search lists" type="search" /><input type="hidden" name="sort" value={sort} /></form>
      </div>
      {lists.length ? <ListGrid lists={lists} /> : (
        <div className="empty"><Drip mood="cry" size={120} /><h2>{q ? `Nobody has ranked "${q}" yet` : "It's quiet in here"}</h2><Link className="btn" href="/create">Make the first list</Link></div>
      )}
      {more && <Link className="btn ghost next" href={to({ page: String(Number(page) + 1) })}>More lists</Link>}
      <Ad />
    </main>
  );
}

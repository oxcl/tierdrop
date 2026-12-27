import type { View } from "@/lib/page";
import { GAME_INFO } from "@/lib/games";
import { Link } from "@/lib/router";
import { posterVars } from "@/lib/site";
import { Ad } from "./Ad";
import { Drip, Fan, ListGrid, Rays, Sticker } from "./bits";
import { ShareList } from "./Copy";
import { Daily } from "./Daily";
import { PartyBar, StartParty } from "./JoinParty";
import { GroupPage } from "./Party";
import { Safety } from "./Safety";

type Of<K extends View["kind"]> = Extract<View, { kind: K }>;

export function Home({ q, sort, page, lists, more, daily, name }: Of<"home">) {
  const front = !q && !page;
  const to = (p: Record<string, string>) => `/?${new URLSearchParams({ ...(q && { q: q }), sort, ...p })}`;
  return (
    <main className="page">
      {daily ? <Daily daily={daily} /> : front && (
        <header className="hello"><Drip size={140} crown /><div><h1>Tier lists you play</h1><p>Quick games in, your ranking out. Then find out who disagrees.</p></div></header>
      )}
      {front && <PartyBar listId={(daily?.list ?? lists[0])?.id} name={name} />}
      <div className="filters">
        <nav aria-label="Sort"><Link href={to({ sort: "hot" })} aria-current={sort !== "new"}>Hot</Link><Link href={to({ sort: "new" })} aria-current={sort === "new"}>New</Link></nav>
        <form role="search"><input name="q" defaultValue={q} placeholder="Search lists" aria-label="Search lists" type="search" /><input type="hidden" name="sort" value={sort} /></form>
      </div>
      {lists.length ? <ListGrid lists={lists} /> : (
        <div className="empty"><Drip mood="cry" size={120} /><h2>{q ? `Nobody has ranked "${q}" yet` : "It's quiet in here"}</h2><Link className="btn" href="/create">Make the first list</Link></div>
      )}
      {more && <Link className="btn ghost next" href={to({ page: String(page + 1) })}>More lists</Link>}
      <Ad />
    </main>
  );
}

export function ListPage({ list, isNew, name }: Of<"list">) {
  const order = list.crowd ?? list.items.map((_, k) => k);
  return (
    <main className="listpage" style={posterVars(list.id)}>
      <header className="poster">
        <Rays />
        {isNew && <p className="live">It's live! Play it first, then send it around.</p>}
        <Fan items={order.map((k) => list.items[k])} />
        <h1>{list.title}</h1>
        <p>by {list.author} · {list.items.length} items · {list.players ? `${list.players.toLocaleString("en")} played` : "be the first to play"}</p>
        <div className="cta"><Link className="btn sun" href={`/l/${list.id}/play`}>Play</Link><StartParty listId={list.id} name={name} /></div>
        <ShareList id={list.id} title={list.title} />
      </header>
      <div className="sheet">
        <h2>{list.crowd ? "The crowd's ranking" : "What's in it"}</h2>
        {list.crowd && <p className="hint">Play before you peek, if you can.</p>}
        <ol className={list.crowd ? "rows ranked" : "pile"}>
          {order.map((k, pos) => <li key={k}>{list.crowd && <b>{pos + 1}</b>}<Sticker item={list.items[k]} lazy /><strong>{list.items[k].name}</strong></li>)}
        </ol>
        <h2>Games in this list</h2>
        <ul className="chips">{list.games.map((g) => <li key={g}><Sticker item={{ name: "", emoji: GAME_INFO[g].icon, image: null }} />{GAME_INFO[g].name}</li>)}</ul>
        <Ad />
        <Safety listId={list.id} authorId={list.authorId} author={list.author} />
      </div>
    </main>
  );
}

export function Group({ result: r, name }: Of<"group">) {
  return (
    <GroupPage r={r}>
      <section className="dare"><Drip mood="wow" size={96} /><h2>Would your friends agree?</h2><p>Play the same list together, live, on your own phones.</p><StartParty listId={r.list.id} name={name} className="btn">Start a party</StartParty></section>
      <Safety listId={r.list.id} authorId={r.list.authorId} author={r.list.author} />
    </GroupPage>
  );
}

export function NotFound() {
  return <main className="page narrow center empty"><Drip mood="cry" size={130} /><h1>This one's gone</h1><p>It may have been deleted, or the link is wrong.</p><Link className="btn" href="/">Find another list</Link></main>;
}

export function NoParty() {
  return (
    <main className="page narrow">
      <div className="empty"><Drip mood="cry" size={120} /><h1>No party here</h1><p>Check the code. Rooms also close when nobody has played for a while.</p></div>
      <PartyBar />
    </main>
  );
}

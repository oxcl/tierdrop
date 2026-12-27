import { posterVars } from "@/lib/site";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Ad } from "@/components/Ad";
import { Fan, Rays, Sticker } from "@/components/bits";
import { ShareList } from "@/components/Copy";
import { StartParty } from "@/components/JoinParty";
import { Safety } from "@/components/Safety";
import { GAME_INFO } from "@/lib/games";
import { viewer } from "@/lib/server";
import { getList } from "@/lib/store";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> };
const load = cache(async (id: string) => getList(id, await viewer()));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const list = await load((await params).id);
  if (!list) return {};
  const description = `Rank ${list.items.slice(0, 3).map((x) => x.name).join(", ")} and more. Takes about a minute.`;
  return { title: list.title, description, openGraph: { title: list.title, description } };
}

export default async function ListPage({ params, searchParams }: Props) {
  const list = await load((await params).id);
  if (!list) notFound();
  const isNew = "new" in (await searchParams);
  const me = await viewer();
  const order = list.crowd ?? list.items.map((_, k) => k);
  return (
    <main className="listpage" style={posterVars(list.id)}>
      <header className="poster">
        <Rays />
        {isNew && <p className="live">It's live! Play it first, then send it around.</p>}
        <Fan items={order.map((k) => list.items[k])} />
        <h1>{list.title}</h1>
        <p>by {list.author} · {list.items.length} items · {list.players ? `${list.players.toLocaleString("en")} played` : "be the first to play"}</p>
        <div className="cta"><Link className="btn sun" href={`/l/${list.id}/play`}>Play</Link><StartParty listId={list.id} name={me?.name} /></div>
        <ShareList id={list.id} title={list.title} />
      </header>
      <div className="sheet">
        <h2>{list.crowd ? "The crowd's ranking" : "What's in it"}</h2>
        {list.crowd && <p className="hint">Play before you peek, if you can.</p>}
        <ol className={list.crowd ? "rows ranked" : "pile"}>
          {order.map((k, pos) => <li key={k}>{list.crowd && <b>{pos + 1}</b>}<Sticker item={list.items[k]} /><strong>{list.items[k].name}</strong></li>)}
        </ol>
        <h2>Games in this list</h2>
        <ul className="chips">{list.games.map((g) => <li key={g}><Sticker item={{ name: "", emoji: GAME_INFO[g].icon, image: null }} />{GAME_INFO[g].name}</li>)}</ul>
        <Ad />
        <Safety listId={list.id} authorId={list.authorId} author={list.author} />
      </div>
    </main>
  );
}

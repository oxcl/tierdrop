"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { Daily, Item, ListCard } from "@/lib/types";
import { Drip, Sticker } from "./bits";

type Data = { user: { id: string; name: string }; lists: ListCard[]; plays: { id: string; title: string; winner: Item }[] };

export function Me() {
  const [d, setD] = useState<Data | null>(null);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [streak, setStreak] = useState(0);
  useEffect(() => { api<{ daily: Daily | null }>("/daily").then((x) => setStreak(x.daily?.streak ?? 0), () => {}); }, []);
  useEffect(() => { api<Data>("/me").then((x) => { setD(x); setName(x.user.name); }, (e) => setNote(e.message)); }, []);
  if (!d) return <main className="page narrow"><p role="status">{note || "Loading…"}</p></main>;
  const wipe = async () => {
    if (!confirm("Delete your profile, lists, pictures and results? This can't be undone.")) return;
    await api("/me", "DELETE").then(() => { location.href = "/"; }, (e) => setNote(e.message));
  };
  const remove = async (l: ListCard) => {
    if (!confirm(`Delete "${l.title}" and everyone's results for it?`)) return;
    await api(`/lists/${l.id}`, "DELETE").then(() => setD({ ...d, lists: d.lists.filter((x) => x !== l) }), (e) => setNote(e.message));
  };
  return (
    <main className="page narrow">
      <header className="hello"><Drip size={110} crown={streak > 2} /><div><h1>{d.user.name === "Guest" ? "Hello, stranger" : `Hello, ${d.user.name}`}</h1><p>{d.plays.length} ranked · {d.lists.length} made{streak > 0 && ` · ${streak} day streak`}</p></div></header>
      <form className="adder" onSubmit={(e) => { e.preventDefault(); api("/me", "PATCH", { name }).then(({ user }) => { setD({ ...d, user }); setNote("Name saved"); }, (x) => setNote(x.message)); }}>
        <input aria-label="Your name" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} /><button className="btn small">Save</button>
      </form>
      <p className="note" role="status">{note}</p>
      <h2>Your results</h2>
      {d.plays.length ? <ul className="rows">{d.plays.map((p) => <li key={p.id}><Link href={`/r/${p.id}`}><Sticker item={p.winner} /><span><strong>{p.title}</strong><small>Winner: {p.winner.name}</small></span></Link></li>)}</ul>
        : <p className="empty"><Drip size={64} />Nothing yet. <Link href="/">Find a list to play.</Link></p>}
      <h2>Your lists</h2>
      {d.lists.length ? <ul className="rows">{d.lists.map((l) => <li key={l.id}><Link href={`/l/${l.id}`}><Sticker item={l.items[0]} /><span><strong>{l.title}</strong><small>{l.players} played</small></span></Link><button className="x" aria-label={`Delete ${l.title}`} onClick={() => remove(l)}>✕</button></li>)}</ul>
        : <p className="empty"><Drip mood="smug" size={64} />No lists yet. <Link href="/create">Make one.</Link></p>}
      <button className="link danger" onClick={wipe}>Delete all my data</button>
    </main>
  );
}

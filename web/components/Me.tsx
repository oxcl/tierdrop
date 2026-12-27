import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Link } from "@/lib/router";
import type { Pic, SetCard } from "@/lib/types";
import { Install } from "./Install";
import { Photo } from "./photo";

type Data = { user: { id: string; name: string }; sets: SetCard[]; results: { id: string; set: string; top: Pic }[] };

export function Me() {
  const [d, setD] = useState<Data | null>(null);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  useEffect(() => { api<Data>("/me").then((x) => { setD(x); setName(x.user.name === "Guest" ? "" : x.user.name); }, (e) => setNote(e.message)); }, []);
  if (!d) return <main className="page"><p role="status">{note || "Loading…"}</p></main>;
  const wipe = async () => {
    if (!confirm("Delete your name, sets, photos and results? This can't be undone.")) return;
    await api("/me", "DELETE").then(() => { location.href = "/"; }, (e) => setNote(e.message));
  };
  const remove = async (s: SetCard) => {
    if (!confirm(`Delete "${s.title}", its photos and everyone's results for it?`)) return;
    await api(`/sets/${s.id}`, "DELETE").then(() => setD({ ...d, sets: d.sets.filter((x) => x !== s) }), (e) => setNote(e.message));
  };
  return (
    <main className="page m-page">
      <h1>{d.user.name === "Guest" ? "You" : d.user.name}</h1>
      <form className="row" onSubmit={(e) => { e.preventDefault(); api("/me", "PATCH", { name }).then(({ user }) => { setD({ ...d, user }); setNote("Name saved"); }, (x) => setNote(x.message)); }}>
        <input aria-label="Your name" placeholder="Your name" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} /><button className="a-btn quiet">Save</button>
      </form>
      <p className="note" role="status">{note}</p>
      <Install />
      <h2>Your sets</h2>
      <div className="pile">
        <Link className="plus" href="/create">+ New set</Link>
        {d.sets.map((s) => <span key={s.id}><Link href={`/set/${s.id}`}><Photo pic={{ ...s.cover, name: s.title }} /></Link><button className="x" aria-label={`Delete ${s.title}`} onClick={() => void remove(s)}>✕</button></span>)}
      </div>
      <h2>What you played</h2>
      {d.results.length ? <div className="pile">{d.results.map((r) => <Link key={r.id} href={`/r/${r.id}`}><Photo pic={{ ...r.top, name: r.set }} /></Link>)}</div> : <p className="hint">Nothing yet. <Link href="/">See what's trending.</Link></p>}
      <button className="link danger" onClick={() => void wipe()}>Delete all my data</button>
    </main>
  );
}

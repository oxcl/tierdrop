import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { GAMES, type GameId } from "@/lib/games";
import { MOST_ROUNDS, cleanMix, surprise } from "@/lib/mix";
import { blobs, local, shrink, stops, together } from "@/lib/own";
import { useRouter } from "@/lib/router";
import { play } from "@/lib/sound";
import type { Pic, Shot } from "@/lib/types";
import { Photo } from "./photo";

const MOST = { items: 64, shots: 6 };
const shotsOf = (p: Pic): Shot[] => [{ src: p.src, at: p.at, wide: p.wide, safe: p.safe }, ...(p.more ?? [])];
const join = (name: string, [first, ...more]: Shot[]): Pic => ({ ...first, name, more: more.length ? more : undefined });

/** Turns photos into a set. Playing it needs no upload. A link does. */
export function Create() {
  const [pics, setPics] = useState<Pic[]>([]);
  const [title, setTitle] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const [everyone, setEveryone] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [chosen, setMix] = useState<GameId[]>([]);
  /** Only what works with this many photos. */
  const mix = cleanMix(chosen, pics.length);
  // Starts with something good, so nobody has to choose. Four photos are enough for the first games.
  useEffect(() => { if (pics.length >= 4 && !mix.length) setMix(surprise(pics.length)); }, [pics.length >= 4]);
  const router = useRouter();
  useEffect(() => { if (local.set) { setPics(local.set.pics); setMix(local.set.mix); setTitle(local.set.title === "My photos" ? "" : local.set.title); } }, []);

  const read = async (list: FileList | null): Promise<Pic[]> => {
    const files = [...(list ?? [])];
    const next: Pic[] = [];
    let bad = 0;
    const still = (await Promise.all(files.map(stops))).filter(Boolean).length;
    setBusy(true);
    // A few at a time, so a big selection doesn't fill up the phone's memory.
    for (let k = 0; k < files.length; k += 4) {
      setNote(files.length > 4 ? `${k} of ${files.length}…` : "");
      for (const r of await Promise.allSettled(files.slice(k, k + 4).map(shrink))) if (r.status === "fulfilled") next.push(r.value); else bad++;
    }
    setBusy(false);
    setNote([bad && `${bad} couldn't be read.`, still && `${still === 1 ? "One GIF is" : `${still} GIFs are`} over 8 MB and won't move.`].filter(Boolean).join(" "));
    return next;
  };
  const add = async (list: FileList | null) => {
    const all = [...pics, ...together(await read(list))];
    if (all.length > MOST.items) setNote(`${MOST.items} is the most that fit.`);
    setPics(all.slice(0, MOST.items));
  };
  const change = (k: number, p: Pic) => setPics((old) => old.map((x, n) => (n === k ? p : x)));
  const keep = () => { local.set = { id: "mine", mix, title: title.trim() || "My photos", author: null, authorId: null, plays: 0, pics }; };
  const publish = async () => {
    if (!title.trim()) return setNote("Give it a name first.");
    keep();
    setBusy(true);
    try {
      const shots = pics.flatMap(shotsOf);
      const ids = new Map<string, string>();
      const queue = [...shots];
      // The first one alone: it may still have to sign this browser in.
      const send = async (s: Shot) => { ids.set(s.src, (await api<{ id: string }>("/images", "POST", blobs.get(s.src))).id); setNote(`Sending ${ids.size} of ${shots.length}…`); };
      await send(queue.shift()!);
      await Promise.all(Array.from({ length: 3 }, async () => { for (let s = queue.shift(); s; s = queue.shift()) await send(s); }));
      const { id } = await api<{ id: string }>("/sets", "POST", { title, mix, public: everyone, items: pics.map((p) => ({ name: p.name, shots: shotsOf(p).map((s) => ({ id: ids.get(s.src), wide: !!s.wide })) })) });
      local.set = null;
      router.push(`/set/${id}`);
    } catch (e) { setNote((e as Error).message); setBusy(false); }
  };

  const one = open === null ? null : pics[open];
  if (one) return (
    <main className="page">
      <div className="one">
        {shotsOf(one).map((s, k, all) => <div key={s.src}><Photo pic={{ ...s, name: "" }} />{all.length > 1 && <button aria-label="Remove this photo" onClick={() => change(open!, join(one.name, all.filter((x) => x !== s)))}>✕</button>}{k > 0 && <button className="main" onClick={() => change(open!, join(one.name, [s, ...all.filter((x) => x !== s)]))}>Show first</button>}</div>)}
        {shotsOf(one).length < MOST.shots && <label className="plus"><input type="file" accept="image/*" multiple onChange={async (e) => { const more = await read(e.target.files); change(open!, join(one.name, [...shotsOf(one), ...more.map(({ src, at, wide }) => ({ src, at, wide }))].slice(0, MOST.shots))); }} />{busy ? "One moment…" : "+ More of this one"}</label>}
      </div>
      <input aria-label="Name" placeholder="Name (you can leave it out)" value={one.name} maxLength={40} onChange={(e) => change(open!, { ...one, name: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") setOpen(null); }} />
      <div className="row"><button className="a-btn quiet" onClick={() => { setPics(pics.filter((_, k) => k !== open)); setOpen(null); }}>Remove</button><button className="a-btn" onClick={() => setOpen(null)}>Done</button></div>
    </main>
  );
  const short = pics.length < 4;
  return (
    <main className={`page c-page ${pics.length ? "" : "empty"}`} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (!busy) void add(e.dataTransfer.files); }}>
      <h1>Your own photos</h1>
      <p className="hint">{pics.length ? "Tap one to name it, or to add more photos of the same one." : "Pick at least four. People, cars, sandwiches, anything."}</p>
      <div className="pile">
        <label className="plus"><input type="file" accept="image/*" multiple onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />{busy ? "One moment…" : "+ Photos or GIFs"}<small>or drop them anywhere here</small></label>
        {pics.map((p, k) => <button key={p.src} onClick={() => setOpen(k)}><Photo pic={p} />{p.more && <i>{p.more.length + 1}</i>}</button>)}
      </div>
      {!!pics.length && <>
        {!short && <>
          <div className="c-head"><h2>Pick the games</h2><button className="a-btn quiet" onClick={() => { play("roll"); setMix(surprise(pics.length)); }}>Surprise me</button></div>
          <p className="hint">Everyone plays them in this order. The last one decides the winner.</p>
          <div className="c-mix">{GAMES.map((g) => {
            const [at, few] = [mix.indexOf(g.id), pics.length < g.min];
            return <button key={g.id} aria-pressed={at >= 0} disabled={few || (at < 0 && mix.length >= MOST_ROUNDS)} onClick={() => { play("tap"); setMix(at < 0 ? [...mix, g.id] : mix.filter((x) => x !== g.id)); }}><i>{at < 0 ? "" : at + 1}</i><b>{g.name}</b><small>{few ? `Needs ${g.min} photos` : g.line}</small></button>;
          })}</div>
        </>}
        <div className="c-side">
        <button className="a-btn" disabled={short || busy || !mix.length} onClick={() => { keep(); router.push("/set/mine"); }}>{short ? `${4 - pics.length} more to go` : mix.length ? "Try it" : "Pick at least one game"}</button>
        <p className="hint">Until you get a link they stay on this device.</p>
        <h2>Send it to friends</h2>
        <input aria-label="Name of your set" placeholder="What's it called?" value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} />
        <label className="check"><input type="checkbox" checked={everyone} onChange={(e) => setEveryone(e.target.checked)} /><span>Show it to everyone on the home page<small>Otherwise only people with the link can open it</small></span></label>
        <button className="a-btn quiet" disabled={short || busy || !mix.length} onClick={() => void publish()}>{busy ? note || "One moment…" : "Get a link"}</button>
        </div>
      </>}
      <p className="note" role="status">{note}</p>
    </main>
  );
}

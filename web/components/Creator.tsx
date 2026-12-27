import { toSticker } from "@/lib/picture";
import { useRouter } from "@/lib/router";
import { nameFrom } from "@/lib/names";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { GAMES, MAX_ITEMS, MIN_ITEMS, type GameId } from "@/lib/engine";
import { GAME_INFO } from "@/lib/games";
import { Sticker, Tile } from "./bits";

/** mine: the maker chose this picture, so suggestions leave it alone. preview: the picture itself, while its sticker is on the way. */
type Draft = { id: string; name: string; emoji: string | null; image: string | null; mine?: boolean; busy?: boolean; preview?: string };
const newId = () => Math.random().toString(36).slice(2);
const EMOJI = /^(\p{RI}\p{RI}|\p{Extended_Pictographic}(?:\ufe0f|\p{EMod})?(?:\u200d\p{Extended_Pictographic}(?:\ufe0f|\p{EMod})?)*)\s*/u;

const parse = (line: string): Draft => {
  const text = line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim();
  const emoji = text.match(EMOJI)?.[1] ?? null;
  const name = text.replace(EMOJI, "").trim().slice(0, 40);
  return { id: newId(), name: name || text.slice(0, 40), emoji, image: null, mine: !!emoji };
};

export function Creator() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [items, setItems] = useState<Draft[]>([]);
  const [text, setText] = useState("");
  const [games, setGames] = useState<GameId[]>([...GAMES]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState("");
  const loaded = useRef(false);
  const picker = useRef<HTMLInputElement>(null);
  const target = useRef("");
  const [over, setOver] = useState(false);
  const now = useRef(items);
  now.current = items;

  useEffect(() => {
    try {
      const d = JSON.parse(localStorage.getItem("draft") ?? "null");
      if (d) { setTitle(d.title); setItems(d.items.filter((x: Draft) => x.name || x.image).map((x: Draft) => ({ ...x, id: x.id ?? newId() }))); setGames(d.games); }
    } catch {}
    loaded.current = true;
  }, []);
  useEffect(() => {
    if (loaded.current) localStorage.setItem("draft", JSON.stringify({ title, items: items.map(({ busy, preview, ...x }) => x), games }));
  }, [title, items, games]);

  /** Finds a picture for everything that came without one. Lists of brands get logos. */
  const fill = (list: Draft[], fresh: Draft[]) => {
    const plain = fresh.filter((x) => x.name && !x.mine && !x.emoji);
    api<{ emoji: (string | null)[]; logos: Record<string, string> }>("/emoji", "POST", { names: plain.map((x) => x.name), used: list.map((x) => x.emoji).filter(Boolean), all: list.map((x) => x.name).filter(Boolean) }).then(({ emoji, logos }) =>
      setItems((old) => old.map((x) => {
        if (x.mine) return x;
        const k = plain.findIndex((y) => y.id === x.id && y.name === x.name);
        return { ...x, emoji: x.emoji ?? (k >= 0 ? emoji[k] : null), image: logos[x.name] ?? null };
      })), () => {});
  };
  const add = (raw: string) => {
    const names = new Set(items.map((x) => x.name.toLowerCase()));
    const fresh = raw.split(/\n/).map(parse).filter((x) => x.name && !names.has(x.name.toLowerCase()) && names.add(x.name.toLowerCase())).slice(0, MAX_ITEMS - items.length);
    const list = [...items, ...fresh];
    setItems(list);
    setText("");
    if (fresh.length) fill(list, fresh);
  };
  const patch = (id: string, p: Partial<Draft>) => setItems((old) => old.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const upload = async (id: string, file: Blob) => {
    const preview = URL.createObjectURL(file);
    patch(id, { busy: true, preview });
    try {
      const { id: image } = await api("/images", "POST", await toSticker(file));
      patch(id, { image, mine: true });
    } catch (e: any) {
      setError(e.message);
      // Nothing worth keeping came of it.
      setItems((old) => old.filter((x) => x.id !== id || x.name || x.emoji));
    }
    patch(id, { busy: false, preview: undefined });
    URL.revokeObjectURL(preview);
  };
  /** One new item per picture, named after its file. A picture called like an existing item goes there. */
  const drop = async (files: File[]) => {
    const pics = files.filter((f) => f.type.startsWith("image/"));
    if (!pics.length) return;
    setError("");
    const list = [...now.current];
    const jobs: [string, File][] = [];
    for (const f of pics) {
      const name = nameFrom(f.name);
      const same = name && list.find((x) => x.name.toLowerCase() === name.toLowerCase());
      if (same) { jobs.push([same.id, f]); continue; }
      if (list.length >= MAX_ITEMS) break;
      const x: Draft = { id: newId(), name, emoji: null, image: null, mine: true, busy: true };
      list.push(x);
      jobs.push([x.id, f]);
    }
    setItems(list);
    const next = async (): Promise<void> => { const job = jobs.shift(); if (job) { await upload(...job); return next(); } };
    await Promise.all([next(), next(), next()]);
  };
  const names = items.map((x) => x.name.trim().toLowerCase());
  const twice = items.find((x, k) => x.name && names.indexOf(names[k]) !== k)?.name;
  const missing = title.trim().length < 3 ? "Add a title" : items.length < MIN_ITEMS ? `Add ${MIN_ITEMS - items.length} more` : names.includes("") ? "Name every picture" : twice ? `"${twice}" is in there twice` : !games.length ? "Pick a game" : "";
  const publish = async () => {
    setBusy(true);
    setError("");
    try {
      const { id } = await api("/lists", "POST", { title, items: items.map(({ name, emoji, image }) => ({ name, emoji, image })), games });
      localStorage.removeItem("draft");
      router.push(`/l/${id}?new=1`);
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  };
  return (
    <main className="page narrow create">
      <div className="maker"><h1>Make a list worth fighting over</h1>{items.length > 0 && <Tile list={{ id: title || "new", title: title || "Your title", items, count: items.length, players: 0 }} />}</div>
      <label className="field">Title
        <input value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} placeholder="Best pizza toppings" />
      </label>
      <section className={`field items ${over ? "over" : ""}`} onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }}
        onDrop={(e) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); setOver(false); drop([...e.dataTransfer.files]); }}>
        <label htmlFor="add">Items <small>{items.length} of {MAX_ITEMS}</small></label>
        <form className="adder" onSubmit={(e) => { e.preventDefault(); add(text); }}>
          <input id="add" value={text} maxLength={60} onChange={(e) => setText(e.target.value)} placeholder="Pineapple" enterKeyHint="next"
            onPaste={(e) => { const pics = [...e.clipboardData.files]; const t = e.clipboardData.getData("text"); if (pics.length && !t) { e.preventDefault(); drop(pics); } else if (t.includes("\n")) { e.preventDefault(); add(t); } }} />
          <button className="btn small" disabled={!text.trim() || items.length >= MAX_ITEMS}>Add</button>
        </form>
        <button className="btn ghost small pics" disabled={items.length >= MAX_ITEMS} onClick={() => { target.current = ""; picker.current!.multiple = true; picker.current!.click(); }}><Sticker item={{ name: "", emoji: "📸", image: null }} />Add photos</button>
        <p className="hint">Type a name and we'll find a sticker or logo for it. Or add photos, as many as you like. Transparent PNGs become cut-out stickers. You can paste a whole list, one per line.</p>
        <ul className="drafts">
          {items.map((x) => {
            const label = x.name || "this picture";
            const rename = <input className="rename" aria-label={`Name for ${label}`} placeholder="Name it" defaultValue={x.name} maxLength={40} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
              onBlur={(e) => { const name = e.target.value.trim(); if (name === x.name || (!name && x.name)) { e.target.value = x.name; return; } patch(x.id, { name }); if (!x.mine) fill(items.map((y) => (y.id === x.id ? { ...x, name, emoji: null } : y)), [{ ...x, name, emoji: null }]); }} />;
            return (
              <li key={x.id} className={x.busy ? "busy" : ""}>
                <button className="x" aria-label={`Remove ${label}`} onClick={() => setItems((old) => old.filter((y) => y.id !== x.id))}>✕</button>
                <button className="face" onClick={() => setEditing(editing === x.id ? "" : x.id)} aria-expanded={editing === x.id} aria-label={`Change ${label}`}>{x.preview ? <img className="mine" src={x.preview} alt="" /> : <Sticker item={x} />}</button>
                {x.busy && <span className="cutting" role="status">Making a sticker…</span>}
                {!x.name || editing === x.id ? rename : <span className="name">{x.name}</span>}
                {editing === x.id && (
                  <div className="change">
                    <button className="btn small" onClick={() => { target.current = x.id; picker.current!.multiple = false; picker.current!.click(); }}>{x.image && x.mine ? "New photo" : "Photo"}</button>
                    <input aria-label={`Emoji for ${label}`} placeholder="Emoji" onChange={(e) => { const m = e.target.value.match(EMOJI)?.[1]; if (m) { patch(x.id, { emoji: m, image: null, mine: true }); setEditing(""); } }} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <input ref={picker} type="file" accept="image/*" hidden onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; setError(""); if (target.current && files[0]) { setEditing(""); upload(target.current, files[0]); } else drop(files); }} />
      </section>
      <fieldset className="field">
        <legend>Games</legend>
        <p className="hint">Players get a mix of the ones you pick. More variety gives sharper rankings.</p>
        <div className="games">
          {GAMES.map((g) => (
            <label key={g} className="game">
              <input type="checkbox" checked={games.includes(g)} onChange={() => setGames((old) => (old.includes(g) ? old.filter((x) => x !== g) : [...old, g]))} />
              <Sticker item={{ name: "", emoji: GAME_INFO[g].icon, image: null }} /><span><strong>{GAME_INFO[g].name}</strong><small>{GAME_INFO[g].blurb}</small></span>
            </label>
          ))}
        </div>
      </fieldset>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn" disabled={!!missing || busy || items.some((x) => x.busy)} onClick={publish}>{busy ? "Publishing…" : missing || "Publish list"}</button>
      <p className="hint center">Lists are public. By publishing you agree to the <a href="/terms">terms</a>.</p>
    </main>
  );
}

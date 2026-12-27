import { Link, useSite } from "@/lib/router";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { api } from "@/lib/api";
import { TIERS } from "@/lib/engine";
import { posterVars } from "@/lib/site";
import { buzz, play, wake } from "@/lib/sound";
import type { Result } from "@/lib/types";
import { Ad } from "./Ad";
import { Drip, Rays, Sticker } from "./bits";
import { Safety } from "./Safety";

export function ResultView({ result: r, mine, fresh }: { result: Result; mine: boolean; fresh: boolean }) {
  const [reveal, setReveal] = useState(fresh);
  const items = r.list.items;
  const winner = items[r.order[0]];
  const who = r.name === "Guest" ? "Someone" : r.name;
  if (reveal) return <Reveal result={r} onDone={() => { history.replaceState(null, "", `/r/${r.id}`); setReveal(false); scrollTo(0, 0); }} />;
  return (
    <main className="result" style={posterVars(r.list.id)}>
      <header className="poster">
        <Rays />
        <p>{mine ? "Your winner" : `${who}'s winner`}</p>
        <div className="hero-sticker"><span className="crown"><Sticker item={{ name: "", emoji: "👑", image: null }} /></span><Sticker item={winner} /></div>
        <h1>{winner.name}</h1>
        <Link href={`/l/${r.list.id}`}>{r.list.title}</Link>
      </header>
      <div className="sheet">
        <Board result={r} fresh={fresh} />
        {r.vs && <Versus result={r} mine={mine} who={who} />}
        <section className="facts">
          <div className="f-badge"><Drip mood="smug" size={64} /><p><strong>{r.badge.title}</strong>{r.badge.line}</p></div>
          {r.agree !== null && <div className="f-agree"><Ring value={r.agree} /><p><strong>In line with the crowd</strong>Out of {r.list.players.toLocaleString("en")} players</p></div>}
          {r.hotTake && <div className="f-take"><Sticker item={items[r.hotTake.item]} /><p><strong>Hottest take: {items[r.hotTake.item].name}</strong>#{r.hotTake.mine + 1} here, #{r.hotTake.crowd + 1} with the crowd</p></div>}
        </section>
        {mine ? <Share result={r} /> : (
          <section className="dare"><Drip mood="wow" size={96} /><h2>Think {who === "Someone" ? "they" : who} got it wrong?</h2><p>Play the same list and see how well you match.</p><Link className="btn" href={`/l/${r.list.id}/play?vs=${r.id}`}>Play it and compare</Link></section>
        )}
        <Ad />
        <Safety listId={r.list.id} authorId={r.list.authorId} author={r.list.author} />
      </div>
    </main>
  );
}

export const Ring = ({ value }: { value: number }) => (
  <span className="score"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" /><circle cx="50" cy="50" r="42" pathLength="100" strokeDasharray={`${value} 100`} /></svg><b>{value}%</b></span>
);

export function Board({ result: r, fresh = false }: { result: Pick<Result, "list" | "order" | "tiers">; fresh?: boolean }) {
  const rows = TIERS.map((t, k) => ({ t, k, row: r.order.filter((_, pos) => r.tiers[pos] === k) })).filter((x) => x.row.length);
  return (
    <section className={`board ${fresh ? "deal" : ""}`} aria-label="Tier list">
      {rows.map(({ t, k, row }, at) => (
        <div key={t} className="tierrow" style={{ "--wait": `${(rows.length - 1 - at) * 0.16}s` } as CSSProperties}>
          <b className={`t${k}`}>{t}</b>
          <ul>{row.map((i) => <li key={i}><Sticker item={r.list.items[i]} /><span>{r.list.items[i].name}</span></li>)}</ul>
        </div>
      ))}
    </section>
  );
}

function Versus({ result: r, mine, who }: { result: Result; mine: boolean; who: string }) {
  const [open, setOpen] = useState(false);
  const v = r.vs!;
  const items = r.list.items;
  const me = mine ? "You" : who;
  const them = v.name === "Guest" ? "Your friend" : v.name;
  const line = v.match >= 85 ? "Basically the same person." : v.match >= 65 ? "You'd survive a road trip." : v.match >= 45 ? "This could get heated." : "How are you even friends?";
  return (
    <section className="versus">
      <div className="faces"><span><Sticker item={items[r.order[0]]} /><small>{me}</small></span><Ring value={v.match} /><span><Sticker item={items[v.winner]} /><small>{them}</small></span></div>
      <h2>{line}</h2>
      {v.clash && <p>Biggest clash: <strong>{items[v.clash.item].name}</strong>. #{v.clash.mine + 1} for {mine ? "you" : who}, #{v.clash.theirs + 1} for {them === "Your friend" ? "your friend" : them}.</p>}
      {open && <ol>{r.order.map((k, pos) => <li key={k} className={k === v.order[pos] ? "same" : ""}><span><Sticker item={items[k]} />{items[k].name}</span><b>{pos + 1}</b><span><Sticker item={items[v.order[pos]]} />{items[v.order[pos]].name}</span></li>)}</ol>}
      <button className="link" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide side by side" : "See side by side"}</button>
    </section>
  );
}

/** `group` shares a party's ranking, which nobody signs. */
export function Share({ result: r, group = false }: { result: Omit<Result, "userId">; group?: boolean }) {
  const kinds = ["tiers", "winner", ...(r.hotTake || r.vs?.clash ? ["take"] : [])];
  const [at, setAt] = useState(0);
  const [name, setName] = useState(r.name === "Guest" ? "" : r.name);
  const [saved, setSaved] = useState(r.name);
  const [note, setNote] = useState("");
  const [signing, setSigning] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);
  const [files, setFiles] = useState<Record<string, { file: File; url: string }>>({});
  const strip = useRef<HTMLDivElement>(null);
  const page = `/${group ? "g" : "r"}/${r.id}`;
  const { origin } = useSite();
  const url = `${origin}${page}`;
  const winner = r.list.items[r.order[0]];
  const kind = kinds[at];

  // Fetched ahead of time: browsers only allow sharing straight after a tap.
  useEffect(() => {
    let live = true;
    const made: string[] = [];
    // One at a time, so the first card is ready as soon as possible.
    (async () => {
      for (const k of kinds) {
        const res = await fetch(`${page}/card?c=${k}&v=${encodeURIComponent(saved)}`).catch(() => null);
        if (!live) return;
        if (!res?.ok) { setFailed((old) => [...old, k]); continue; }
        const b = await res.blob();
        const u = URL.createObjectURL(b);
        made.push(u);
        setFiles((old) => ({ ...old, [k]: { file: new File([b], `tierdrop-${k}.png`, { type: "image/png" }), url: u } }));
      }
    })();
    return () => { live = false; made.forEach((u) => URL.revokeObjectURL(u)); setFiles({}); setFailed([]); };
  }, [page, saved, kinds.length]);

  const copy = (text: string, done: string) => navigator.clipboard.writeText(text).then(() => { setNote(done); play("tap"); }, () => setNote("Couldn't copy. Your browser blocked it."));
  const share = async () => {
    const data: ShareData = { title: r.list.title, text: `${group ? "Our" : "My"} #1 in "${r.list.title}" is ${winner.name}. Bet you disagree.`, url };
    if (!navigator.share) return copy(`${data.text} ${url}`, "Copied. Paste it anywhere.");
    const file = files[kind]?.file;
    if (file && navigator.canShare?.({ files: [file] })) data.files = [file];
    await navigator.share(data).catch((e) => { if (e.name !== "AbortError") copy(url, "Link copied"); });
  };
  const rename = () => {
    if (!name.trim() || name.trim() === saved) return;
    setSigning(true);
    api("/me", "PATCH", { name }).then(({ user }) => { setName(user.name); setSaved(user.name); setNote("Signed!"); }, (e) => setNote(e.message)).finally(() => setSigning(false));
  };
  // Never hand over an unsigned picture while the signed one is on its way.
  const ready = !signing && (!!files[kind] || failed.includes(kind));
  return (
    <section className="share">
      <h2>{group ? "Show everyone who missed it" : "Start an argument"}</h2>
      {!group && <label className="sign"><span>Sign it</span><input value={name} maxLength={24} placeholder="Your name" onChange={(e) => setName(e.target.value)} onBlur={rename} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} /></label>}
      <div className="cards" ref={strip} onScroll={(e) => { const el = e.currentTarget; const w = (el.firstElementChild as HTMLElement).offsetWidth + 16; setAt(Math.min(kinds.length - 1, Math.round(el.scrollLeft / w))); }}>
        {kinds.map((k, n) => (
          <button key={k} aria-pressed={n === at} aria-label={{ tiers: "Tier list card", winner: "Winner card", take: "Hot take card" }[k]} onClick={() => { strip.current!.children[n].scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" }); setAt(n); }}>
            {files[k] ? <img src={files[k].url} alt="" /> : <Drip mood="wow" size={60} />}
          </button>
        ))}
      </div>
      <button className="btn" disabled={!ready} onClick={share}>{ready ? "Share this card" : "Getting it ready…"}</button>
      <div className="trio">
        <button className="btn ghost" onClick={() => copy(`${r.grid}\n${url}`, "Emoji grid copied")}>Copy emoji</button>
        <button className="btn ghost" onClick={() => copy(url, "Link copied")}>Copy link</button>
        <a className="btn ghost" href={files[kind]?.url ?? `${page}/card?c=${kind}`} download={`tierdrop-${kind}.png`}>Save</a>
      </div>
      <p className="note" role="status">{note}</p>
      {!group && <div className="more"><Link href={`/l/${r.list.id}/play`}>Play again</Link><Link href="/">More lists</Link><Link href="/create">Make your own</Link></div>}
    </section>
  );
}

/** Third, second, a breath, then the winner. Tap to skip. */
export function Reveal({ result: r, onDone, whose = "Your", next = "See my tier list" }: { result: Pick<Result, "list" | "order">; onDone: () => void; whose?: string; next?: string }) {
  const [step, setStep] = useState(0);
  const items = r.list.items;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => {
    wake();
    const beats: [number, () => void][] = [
      [350, () => { setStep(1); play("third"); buzz(15); }],
      [1350, () => { setStep(2); play("second"); buzz(15); }],
      [2250, () => { setStep(3); play("roll"); }],
      [3300, () => { setStep(4); play("win"); buzz([30, 40, 80]); }],
    ];
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setStep(4); return; }
    timers.current = beats.map(([ms, fn]) => setTimeout(fn, ms));
    return () => timers.current.forEach(clearTimeout);
  }, []);
  const skip = () => {
    if (step === 4) return;
    timers.current.forEach(clearTimeout);
    setStep(4);
    play("win");
  };
  const place = (pos: number, shown: boolean) => (
    <div className={`place p${pos} ${shown ? "in" : ""}`}>
      {!shown && pos === 0 && <Sticker item={items[r.order[0]]} className="shadow" />}
      {shown && <><Sticker item={items[r.order[pos]]} /><span className="nametag">{items[r.order[pos]].name}</span></>}
      <b>{pos + 1}</b>
    </div>
  );
  return (
    <main className={`reveal step${step}`} onClick={skip}>
      {step === 4 && <><Rays /><Confetti /></>}
      <p>{step < 1 ? r.list.title : step < 3 ? "In the top three…" : step === 3 ? `And ${whose.toLowerCase()} winner is…` : `${whose} winner`}</p>
      <h1 aria-live="assertive">{step === 4 ? items[r.order[0]].name : "\u00a0"}</h1>
      <div className="podium">{place(1, step >= 2)}{place(0, step >= 4)}{place(2, step >= 1)}</div>
      <button className="btn sun" disabled={step < 4} onClick={onDone}>{next}</button>
    </main>
  );
}

function Confetti() {
  const colors = ["#ff5a5f", "#ffc53d", "#2bcb92", "#4a9bff", "#ff7fb0", "#fff"];
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: 70 }, (_, k) => {
        const a = (k * 137.5 * Math.PI) / 180;
        const d = 30 + ((k * 53) % 60);
        return <i key={k} style={{ background: colors[k % 6], "--x": `${Math.cos(a) * d}vmin`, "--y": `${Math.sin(a) * d - 35}vmin`, "--r": `${(k * 97) % 720}deg`, animationDuration: `${2.2 + (k % 7) * 0.22}s` } as CSSProperties} />;
      })}
    </div>
  );
}

"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { api } from "@/lib/api";
import { TIERS } from "@/lib/engine";
import { HOST, SITE, TIER_COLORS, posterVars } from "@/lib/site";
import { buzz, muted, play, setMuted, wake } from "@/lib/sound";
import type { GroupResult, ListCard, Party as State, PartyPlayer } from "@/lib/types";
import { Drip, Fan, Rays, Sticker, Tile } from "./bits";
import { Leave, Speaker, Stage, X, firstTime, useKeys } from "./Player";
import { Board, Reveal, Share } from "./ResultView";

const Face = ({ face }: { face: string }) => <Sticker item={{ name: "", emoji: face, image: null }} />;

/** A live party. The server is in charge: this shows what it says and asks again every second. */
export function Party({ initial, name }: { initial: State; name: string }) {
  const [p, setP] = useState(initial);
  const [error, setError] = useState("");
  const [gone, setGone] = useState("");
  const [lost, setLost] = useState(false);
  const sent = useRef(0);
  const shown = useRef(0);
  const code = initial.code;

  /** Runs a request and shows its answer, unless a newer one is already on screen. */
  const ask = useCallback(async (path = "", body?: unknown) => {
    const turn = ++sent.current;
    const next = await api<State>(`/parties/${code}${path}`, body === undefined ? "GET" : "POST", body, true, 7000);
    if (turn > shown.current) { shown.current = turn; setP(next); }
    return next;
  }, [code]);
  const act = (path: string, body: unknown) => { setError(""); return ask(path, body).then(() => true, (e) => { setError(e.message); return false; }); };

  useEffect(() => {
    if (gone) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    let misses = 0;
    const loop = async (wait: number) => {
      timer = setTimeout(async () => {
        let next = 1000;
        try {
          const s = await ask();
          misses = 0;
          setLost(false);
          // Asks again right when the card should be over, so everyone moves on together.
          next = !s.you || s.phase === "end" ? 2500 : s.phase === "lobby" ? 1300 : Math.min(1000, Math.max(400, s.left + 60));
        } catch (e) {
          if (/no party with that code/i.test((e as Error).message)) return void (live && setGone((e as Error).message));
          if (++misses > 1) setLost(true);
          next = 2000;
        }
        if (live) loop(next);
      }, wait);
    };
    loop(600);
    return () => { live = false; clearTimeout(timer); };
  }, [ask, gone]);

  // Every picture is fetched in the lobby, so nobody loses time on a card that's still loading.
  useEffect(() => { for (const x of p.list.items) if (x.image || x.emoji) new Image().src = x.image ? `/i/${x.image}` : `/e/${encodeURIComponent(x.emoji!)}`; }, [p.list.id]);

  // Phones shouldn't fall asleep while someone waits for the others.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | undefined;
    const hold = () => { if (document.visibilityState === "visible") (navigator as any).wakeLock?.request("screen").then((l: typeof lock) => { lock = l; }, () => {}); };
    hold();
    document.addEventListener("visibilitychange", hold);
    return () => { document.removeEventListener("visibilitychange", hold); lock?.release().catch(() => {}); };
  }, []);

  // A little fanfare whenever somebody walks in.
  const count = useRef(p.players.length);
  useEffect(() => { if (p.phase === "lobby" && p.players.length > count.current) play("drop", 1.15); count.current = p.players.length; }, [p.players.length, p.phase]);

  if (gone) return <main className="page narrow"><div className="empty"><Drip mood="cry" size={120} /><h1>This party is over</h1><p>Rooms close when nobody has played for a while, or when their list is taken down.</p><Link className="btn" href="/">Find a list</Link></div></main>;
  const me = p.players.find((x) => x.id === p.you);
  const host = p.players.find((x) => x.id === p.hostId);
  const boss = !!me && p.hostId === me.id;
  const banner = lost && <p className="lost" role="status">Lost the connection. Trying again…</p>;
  if (!me) return <Join p={p} name={name} error={error} onJoin={(as) => act("/join", { name: as })} />;
  if (p.phase === "lobby") return <>{banner}<Lobby p={p} boss={boss} host={host?.name ?? "the host"} error={error} act={act} /></>;
  if (p.phase === "end" && p.result) return <End key={p.result.id} p={p} r={p.result} boss={boss} host={host?.name ?? "the host"} error={error} act={act} />;
  return <>{banner}<Table key={p.round} p={p} me={me} act={act} /></>;
}

type Act = (path: string, body: unknown) => Promise<boolean>;

function Join({ p, name, error, onJoin }: { p: State; name: string; error: string; onJoin: (name: string) => Promise<boolean> }) {
  const [as, setAs] = useState(name);
  const [busy, setBusy] = useState(false);
  const host = p.players.find((x) => x.id === p.hostId);
  return (
    <main className="lobby" style={posterVars(p.list.id)}>
      <Rays />
      <Fan items={p.list.items} />
      <h1>{host ? `${host.name}'s party` : "Join the party"}</h1>
      <p>{p.list.title}{p.phase !== "lobby" && ". They've started, but you can jump in."}</p>
      <Crowd players={p.players} />
      <form className="joinform" onSubmit={async (e) => { e.preventDefault(); wake(); setBusy(true); await onJoin(as); setBusy(false); }}>
        <input value={as} maxLength={24} placeholder="Your name" aria-label="Your name" autoComplete="nickname" onChange={(e) => setAs(e.target.value)} />
        <button className="btn sun" disabled={busy || !as.trim()}>{busy ? "Joining…" : "Join in"}</button>
      </form>
      <p className="alert" role="alert">{error}</p>
    </main>
  );
}

const Crowd = ({ players, you, hostId, onKick }: { players: PartyPlayer[]; you?: string | null; hostId?: string; onKick?: (p: PartyPlayer) => void }) => (
  <ul className="crowd" aria-label="Players">
    {players.map((x) => (
      <li key={x.id} className={x.here ? "" : "away"}>
        <Face face={x.face} />
        <span className="nametag">{x.name}{x.id === you && " (you)"}</span>
        {x.id === hostId && <span className="hostmark" title="Host"><Face face="👑" /><span className="sr">Host</span></span>}
        {onKick && x.id !== you && <button className="x" aria-label={`Remove ${x.name}`} onClick={() => onKick(x)}>✕</button>}
      </li>
    ))}
  </ul>
);

function Lobby({ p, boss, host, error, act }: { p: State; boss: boolean; host: string; error: string; act: Act }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const url = `${SITE}/p/${p.code}`;
  const ready = p.players.filter((x) => x.here).length >= 2;
  const invite = async () => {
    wake();
    if (navigator.share) return void navigator.share({ title: "Tierdrop party", text: `Rank "${p.list.title}" with me. Party code: ${p.code}`, url }).catch(() => {});
    await navigator.clipboard.writeText(url).then(() => setNote("Link copied. Send it to your friends."), () => setNote(url));
  };
  const leave = () => { api(`/parties/${p.code}/leave`, "POST", {}).catch(() => {}); router.push(`/l/${p.list.id}`); };
  return (
    <main className="lobby" style={posterVars(p.list.id)}>
      <Rays />
      <div className="lobbytop"><button className="x" aria-label="Leave the party" onClick={leave}><X /></button></div>
      <p className="playing">Ranking <strong>{p.list.title}</strong></p>
      <div className="ticket">
        <div><p>Join at {HOST} with code</p><h1 className="code" aria-label={`Party code ${[...p.code].join(" ")}`}>{p.code}</h1><button className="btn" onClick={invite}>Invite friends</button></div>
        <img src={`/p/${p.code}/qr`} alt="QR code that opens this party" width={150} height={150} />
      </div>
      <p className="alert" role="status">{error || note}</p>
      <Crowd players={p.players} you={p.you} hostId={p.hostId} onKick={boss ? (x) => { if (confirm(`Remove ${x.name} from the party?`)) act("/host", { do: "kick", id: x.id }); } : undefined} />
      <div className="lobbygo">
        {boss ? (
          <>
            <button className="btn sun" disabled={!ready || busy} onClick={async () => { wake(); setBusy(true); await act("/host", { do: "start" }); setBusy(false); }}>{ready ? `Start with ${p.players.filter((x) => x.here).length} players` : "Waiting for someone to join…"}</button>
            <button className="btn glass small" aria-expanded={picking} onClick={() => setPicking(!picking)}>{picking ? "Keep this list" : "Pick another list"}</button>
          </>
        ) : <p className="waiting"><Drip mood="wow" size={64} />Waiting for {host} to start</p>}
      </div>
      {boss && picking && <PickList current={p.list.id} onPick={async (id) => { if (await act("/host", { do: "list", listId: id })) setPicking(false); }} />}
    </main>
  );
}

function PickList({ current, onPick }: { current: string; onPick: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [lists, setLists] = useState<ListCard[] | null>(null);
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => api<{ lists: ListCard[] }>(`/lists?sort=hot&q=${encodeURIComponent(q)}`).then((r) => live && setLists(r.lists), () => live && setLists([])), q ? 300 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [q]);
  return (
    <section className="picklist">
      <input type="search" value={q} placeholder="Search lists" aria-label="Search lists" onChange={(e) => setQ(e.target.value)} />
      <ul className="grid">{lists?.filter((l) => l.id !== current).map((l) => <li key={l.id}><button onClick={() => onPick(l.id)}><Tile list={l} /></button></li>)}</ul>
      {lists?.length === 0 && <p>No lists found.</p>}
    </section>
  );
}

/** The cards themselves: the same stages as playing alone, plus a clock and everyone's faces. */
function Table({ p, me, act }: { p: State; me: PartyPlayer; act: Act }) {
  const router = useRouter();
  const [quiet, setQuiet] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [mine, setMine] = useState(me.done ? p.n : -1);
  const [failed, setFailed] = useState(false);
  const from = useRef("50% 60%");
  const intros = useRef(new Map<number, boolean>());
  const before = useRef<State | null>(null);
  useKeys();
  useEffect(() => setQuiet(muted()), []);
  const show = p.phase === "show";
  if (!intros.current.has(p.n) && p.question) intros.current.set(p.n, firstTime(p.question.g));
  // The verdict on the last card stays underneath while the next stage opens over it.
  useEffect(() => { if (show) before.current = p; }, [show, p]);

  useEffect(() => { play(show ? "roll" : "swoosh", show ? 1.6 : 1); }, [show, p.n]);
  // The mood of the verdict decides its sound. Quick ticks warn that time is running out.
  useEffect(() => {
    if (show) { const t = setTimeout(() => { play(p.verdict?.mood === "wow" ? "hot" : p.verdict?.mood === "cry" ? "slow" : "pick"); buzz(20); }, 350); return () => clearTimeout(t); }
    if (mine === p.n || p.question?.g === "blitz") return;
    const ticks = [3, 2, 1].map((s) => p.left - s * 1000).filter((ms) => ms > 0).map((ms, k) => setTimeout(() => play("tick", 1 + k * 0.2), ms));
    return () => ticks.forEach(clearTimeout);
  }, [show, p.n, mine]);

  const last = useRef(-1);
  const answer = async (a: number[]) => {
    const n = p.n;
    setMine(n);
    last.current = n;
    setFailed(false);
    buzz();
    // One more go on a bad connection. After that the card is lost, but the party goes on.
    if (!(await act("/answer", { n, a })) && !(await new Promise((r) => setTimeout(r, 700)).then(() => act("/answer", { n, a }))) && last.current === n) setFailed(true);
  };
  const q = p.question;
  const waiting = p.players.filter((x) => x.here && !x.done && x.id !== me.id);
  const done = me.done || mine === p.n;
  const text = failed ? "That one didn't get through. Check your connection." : !waiting.length ? "And the verdict is…" : waiting.length === 1 ? `Waiting for ${waiting[0].name}` : `Waiting for ${waiting.length} others`;
  return (
    <main className="play party" onPointerDownCapture={(e) => { wake(); from.current = `${e.clientX}px ${e.clientY}px`; }}>
      {!show && before.current && before.current.n === p.n - 1 && <Verdict p={before.current} still />}
      {q && <Stage key={p.n} card={{ n: p.n, q, intro: intros.current.get(p.n) ?? false }} live={!show && !done} from={from.current} items={q.i.map((k) => p.list.items[k])} share={null} onAnswer={answer} />}
      {show && p.verdict && <Verdict p={p} />}
      <header className={`playbar on-${show ? "final" : q?.g}`}>
        <button className="x" onClick={() => setLeaving(true)} aria-label="Leave the party"><X /></button>
        <div className="clockbox">
          <Clock key={`${p.n}${p.phase}`} left={p.left} time={p.time} quiet={show} />
          <ul aria-label="Who has answered">{p.players.map((x) => <li key={x.id} className={`${x.here ? "" : "away"} ${x.done || (x.id === me.id && done) ? "done" : ""}`}><Face face={x.face} /><span className="sr">{x.name}: {x.done ? "answered" : "thinking"}</span></li>)}</ul>
        </div>
        <button className="x" onClick={() => { setMuted(!quiet); setQuiet(!quiet); wake(); }} aria-label="Sound" aria-pressed={!quiet}><Speaker off={quiet} /></button>
      </header>
      <div className={`say ${!show && done ? "on" : ""}`} role="status">{!show && done && <><Drip mood={failed ? "cry" : "smug"} size={72} /><strong>{text}</strong></>}</div>
      {leaving && <Leave text="The others will carry on without you." onStay={() => setLeaving(false)} onGo={() => { api(`/parties/${p.code}/leave`, "POST", {}).catch(() => {}); router.push(`/l/${p.list.id}`); }} />}
    </main>
  );
}

/** Drains over the time that's left. Set once per card, so polling doesn't make it jump. */
function Clock({ left, time, quiet }: { left: number; time: number; quiet: boolean }) {
  const [style] = useState({ "--time": `${time}ms`, "--gone": `${Math.min(0, left - time)}ms` } as CSSProperties);
  return <div className={`bar clock ${quiet ? "calm" : ""}`} role="timer" aria-label="Time left"><i style={style} /></div>;
}

function Verdict({ p, still = false }: { p: State; still?: boolean }) {
  const v = p.verdict!;
  const by = new Map(p.players.map((x) => [x.id, x]));
  return (
    <div className={`verdict ${still ? "still" : ""}`} aria-hidden={still}>
      <header><Drip mood={v.mood} size={92} /><h1 role={still ? undefined : "status"}>{v.text}</h1></header>
      <ol>
        {v.picks.map((g, k) => (
          <li key={g.label} style={{ "--wait": `${0.12 + k * 0.1}s` } as CSSProperties} className={k === 0 && g.who.length > (v.picks[1]?.who.length ?? 0) ? "lead" : ""}>
            {g.item !== null ? <Sticker item={p.list.items[g.item]} /> : g.tier !== null ? <b className="letter" style={{ background: TIER_COLORS[g.tier] }}>{TIERS[g.tier]}</b> : null}
            <div><strong>{g.label}</strong><ul>{g.who.map((id) => by.get(id)).filter((x) => !!x).map((x) => <li key={x.id}><Face face={x.face} /><span>{x.id === p.you ? "You" : x.name}</span></li>)}</ul></div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function End({ p, r, boss, host, error, act }: { p: State; r: GroupResult; boss: boolean; host: string; error: string; act: Act }) {
  const [reveal, setReveal] = useState(true);
  const [picking, setPicking] = useState(false);
  if (reveal) return <Reveal result={r} whose="The group's" next="See how you all did" onDone={() => { setReveal(false); scrollTo(0, 0); }} />;
  return (
    <GroupPage r={r}>
      <section className="again">
        {boss ? (
          <>
            <button className="btn sun" onClick={() => setPicking(!picking)} aria-expanded={picking}>{picking ? "Never mind" : "Next list, same people"}</button>
            <button className="btn ghost" onClick={() => act("/host", { do: "again" })}>Play this one again</button>
            {picking && <PickList current={r.list.id} onPick={(id) => act("/host", { do: "list", listId: id })} />}
          </>
        ) : <p className="waiting"><Drip mood="wow" size={56} />Stick around. {host} can start another round.</p>}
        {p.playId && <Link className="btn ghost" href={`/r/${p.playId}`} target="_blank">See my own tier list</Link>}
        {error && <p className="error" role="alert">{error}</p>}
      </section>
      <Share result={r} group />
    </GroupPage>
  );
}

/** A party's ranking. Also the public page behind a shared link. */
export function GroupPage({ r, children }: { r: GroupResult; children: React.ReactNode }) {
  const winner = r.list.items[r.order[0]];
  return (
    <main className="result" style={posterVars(r.list.id)}>
      <header className="poster">
        <Rays />
        <p>{r.name === "Guest" ? "The group's winner" : `${r.name} agreed on`}</p>
        <div className="hero-sticker"><span className="crown"><Sticker item={{ name: "", emoji: "👑", image: null }} /></span><Sticker item={winner} /></div>
        <h1>{winner.name}</h1>
        <Link href={`/l/${r.list.id}`}>{r.list.title}</Link>
      </header>
      <div className="sheet">
        <Board result={r} />
        {r.awards.length > 0 && <section className="facts awards">{r.awards.map((a) => <div key={a.title}><Sticker item={{ name: "", emoji: a.icon, image: null }} /><p><strong>{a.title}</strong>{a.line}</p></div>)}</section>}
        {r.players.length > 2 && r.players.some((x) => x.sync !== null) && (
          <section className="syncs"><h2>In sync with the others</h2><ol>{[...r.players].sort((x, y) => (y.sync ?? -1) - (x.sync ?? -1)).map((x, k) => <li key={k}><Face face={x.face} /><strong>{x.name}</strong><span className="meter"><i style={{ width: `${x.sync ?? 0}%` }} /></span><b>{x.sync === null ? "–" : `${x.sync}%`}</b></li>)}</ol></section>
        )}
        {children}
      </div>
    </main>
  );
}

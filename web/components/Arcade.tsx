import { type PointerEvent as Touch, type ReactNode, useEffect, useRef, useState } from "react";
import { nameFrom } from "@/lib/names";
import sets from "@/lib/photos.json";
import { buzz, play, wake } from "@/lib/sound";
import "./arcade.css";

/** Games on trial. The page isn't linked from anywhere, and nothing played here is saved. */
type Pic = { name: string; src: string; at?: string };
type Game = { id: string; name: string; line: string; min: number; Play: (p: { pics: Pic[]; end: (e: ReactNode) => void }) => ReactNode };

const shuffle = <T,>(list: T[]) => {
  const a = [...list];
  for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; }
  return a;
};
const Photo = ({ pic, className = "", children }: { pic: Pic; className?: string; children?: ReactNode }) => (
  <span className={`ph ${className}`}><img src={pic.src} alt={pic.name} style={{ objectPosition: pic.at }} draggable={false} />{pic.name && <b>{pic.name}</b>}{children}</span>
);
const Winner = ({ pic, title, children }: { pic: Pic; title: string; children?: ReactNode }) => (
  <div className="a-win"><Photo pic={{ ...pic, name: "" }} /><div><small>{title}</small><h1>{pic.name}</h1>{children}</div></div>
);
const Strip = ({ rows }: { rows: { label: ReactNode; pic: Pic; color?: string }[] }) => (
  <ul className="a-strip">{rows.map((r, k) => <li key={k}><Photo pic={r.pic} /><i style={{ background: r.color }}>{r.label}</i></li>)}</ul>
);

// --- two at a time ------------------------------------------------------------------------------

/** Two photos that fill the screen. The pick takes over for a moment before the next pair. */
function Versus({ pair, note, onPick, badge }: { pair: [Pic, Pic]; note: string; onPick: (k: number) => void; badge?: ReactNode[] }) {
  const [won, setWon] = useState<number | null>(null);
  useEffect(() => {
    if (won === null) return;
    const t = setTimeout(() => { setWon(null); onPick(won); }, 620);
    return () => clearTimeout(t);
  }, [won]);
  return (
    <div className="a-vs">
      {pair.map((p, k) => (
        <button key={p.src} className={won === null ? "" : won === k ? "won" : "lost"} disabled={won !== null} onClick={() => { play("pick"); buzz(); setWon(k); }}><Photo pic={p}>{badge?.[k]}</Photo></button>
      ))}
      <em className={won === null ? "" : "gone"}>{note}</em>
    </div>
  );
}

function Knockout({ pics, end }: { pics: Pic[]; end: (e: ReactNode) => void }) {
  const [round, setRound] = useState(() => pics.slice(0, 2 ** Math.min(4, Math.floor(Math.log2(pics.length)))));
  const [through, setThrough] = useState<Pic[]>([]);
  const [out, setOut] = useState<Pic[]>([]);
  const k = through.length * 2;
  const name = round.length === 2 ? "Final" : round.length === 4 ? "Semi-final" : `Round of ${round.length}`;
  return <Versus pair={[round[k], round[k + 1]]} note={round.length === 2 ? name : `${name} · ${k / 2 + 1}/${round.length / 2}`} onPick={(w) => {
    const [win, lose] = [round[k + w], round[k + 1 - w]];
    const beaten = [lose, ...out];
    setOut(beaten);
    if (round.length === 2) { play("win"); return end(<Winner pic={win} title="Your winner"><Strip rows={beaten.slice(0, 3).map((pic, n) => ({ pic, label: n === 0 ? 2 : "3–4" }))} /></Winner>); }
    if (k + 2 === round.length) { play("swoosh"); setRound(shuffle([...through, win])); setThrough([]); } else setThrough([...through, win]);
  }} />;
}

function King({ pics, end }: { pics: Pic[]; end: (e: ReactNode) => void }) {
  const [pair, setPair] = useState<[Pic, Pic]>([pics[0], pics[1]]);
  const [king, setKing] = useState(-1);
  const [n, setN] = useState(2);
  const [streak, setStreak] = useState(0);
  const [reigns, setReigns] = useState<{ pic: Pic; n: number }[]>([]);
  const crown = (k: number) => (k === king ? <i key="c" className="a-crown">👑 {streak} in a row</i> : null);
  return <Versus pair={pair} badge={[crown(0), crown(1)]} note={king < 0 ? "Who starts on the throne?" : `${pics.length - n + 1} left to face`} onPick={(w) => {
    const held = w === king;
    const now = held ? streak + 1 : 1;
    const past = held || king < 0 ? reigns : [...reigns, { pic: pair[king], n: streak }];
    if (!held && streak > 2) play("hot");
    if (n >= pics.length) {
      play("win");
      const best = [...past, { pic: pair[w], n: now }].sort((a, b) => b.n - a.n);
      return end(<Winner pic={pair[w]} title={`Still on the throne, ${now} in a row`}><Strip rows={best.slice(0, 4).map((r) => ({ pic: r.pic, label: `${r.n} in a row` }))} /></Winner>);
    }
    const next: [Pic, Pic] = [...pair];
    next[1 - w] = pics[n];
    setPair(next); setKing(w); setN(n + 1); setStreak(now); setReigns(past);
  }} />;
}

// --- arranging ----------------------------------------------------------------------------------

/** Lets anything marked data-pic be dragged onto anything marked data-slot. A plain tap stays a tap. */
function useDrag(onDrop: (pic: number, slot: number) => void) {
  const [ghost, setGhost] = useState<{ pic: number; x: number; y: number } | null>(null);
  const start = useRef<{ pic: number; x: number; y: number; on: boolean } | null>(null);
  const moved = useRef(false);
  const at = (e: Touch) => Number((document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-slot]") as HTMLElement | null)?.dataset.slot ?? -1);
  return {
    ghost, moved,
    bind: {
      onPointerDown: (e: Touch) => {
        moved.current = false;
        const el = (e.target as HTMLElement).closest("[data-pic]") as HTMLElement | null;
        if (el) start.current = { pic: Number(el.dataset.pic), x: e.clientX, y: e.clientY, on: false };
      },
      onPointerMove: (e: Touch) => {
        const s = start.current;
        if (!s || (!s.on && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 9)) return;
        if (!s.on) { s.on = moved.current = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }
        setGhost({ pic: s.pic, x: e.clientX, y: e.clientY });
      },
      onPointerUp: (e: Touch) => { const s = start.current; start.current = null; setGhost(null); if (s?.on) { const slot = at(e); if (slot >= 0) onDrop(s.pic, slot); } },
      onPointerCancel: () => { start.current = null; setGhost(null); },
    },
  };
}

type Slot = { label: string; color: string };
/** Slots to fill, in any order and as often as you like, until it's locked in. */
function Board({ pics, slots, one, title, onLock }: { pics: Pic[]; slots: Slot[]; one?: boolean; title: string; onLock: (order: number[]) => void }) {
  const [put, setPut] = useState<(number | null)[]>(() => slots.map(() => null));
  const [picked, setPicked] = useState<number | null>(null);
  const hand = pics.map((_, k) => k).filter((k) => !put.includes(k));
  const held = picked ?? hand[0] ?? null;
  const place = (pic: number, slot: number) => {
    const next = put.map((p) => (p === pic ? null : p));
    if (next[slot] !== null) {
      // Makes room by pushing the others towards the nearest gap.
      const gaps = next.flatMap((p, k) => (p === null ? [k] : []));
      const gap = gaps.reduce((a, b) => (Math.abs(b - slot) < Math.abs(a - slot) ? b : a));
      const step = gap > slot ? -1 : 1;
      for (let k = gap; k !== slot; k += step) next[k] = next[k + step];
    }
    next[slot] = pic;
    play("drop"); buzz();
    setPut(next); setPicked(null);
  };
  const { ghost, moved, bind } = useDrag(place);
  const show = one ? (held ?? put[0]) : null;
  const done = !hand.length;
  return (
    <div className={`a-board ${one ? "a-one" : "a-rows"}`} {...bind}>
      <h2>{done ? (one ? "Happy with it? Move anything around." : "Sure? You can still swap.") : title}</h2>
      {show !== null && <div className="a-hero" data-pic={show}><Photo key={show} pic={pics[show]} />{hand.length > 1 && <em>{hand.length - 1} more to come</em>}</div>}
      <div className="a-slots">
        {slots.map((s, k) => {
          const p = put[k];
          return (
            <button key={k} data-slot={k} data-pic={p ?? undefined} className={p !== null && p === picked ? "held" : ""} aria-label={`${s.label}${p === null ? "" : `: ${pics[p].name}`}`} onClick={() => {
              if (moved.current) return;
              if (picked !== null) return picked === p ? setPicked(null) : place(picked, k);
              if (held !== null) return place(held, k);
              if (p !== null) { play("tap"); setPicked(p); }
            }}>
              <i style={{ background: s.color }}>{s.label}</i>{p !== null && <Photo pic={pics[p]} />}
            </button>
          );
        })}
      </div>
      {!one && !done && <div className="a-hand">{hand.map((k) => <button key={k} data-pic={k} className={k === held ? "held" : ""} onClick={() => { if (!moved.current) { play("tap"); setPicked(k); } }}><Photo pic={pics[k]} /></button>)}</div>}
      {done && <button className="a-btn" onClick={() => { play("win"); onLock(put as number[]); }}>Lock it in</button>}
      {ghost && <div className="a-ghost" style={{ left: ghost.x, top: ghost.y }}><Photo pic={pics[ghost.pic]} /></div>}
    </div>
  );
}

const TIERS: Slot[] = [["S", "#ff5a5f"], ["A", "#ff9a3d"], ["B", "#ffc53d"], ["C", "#2bcb92"], ["D", "#4a9bff"]].map(([label, color]) => ({ label, color }));
function Mini({ pics, end }: { pics: Pic[]; end: (e: ReactNode) => void }) {
  const five = pics.slice(0, 5);
  return <Board pics={five} slots={TIERS} title="Five tiers, one spot each" onLock={(o) => end(<div className="a-sum"><h1>Fight me</h1><Strip rows={o.map((p, k) => ({ pic: five[p], ...TIERS[k] }))} /></div>)} />;
}
function Rank({ pics, end }: { pics: Pic[]; end: (e: ReactNode) => void }) {
  const ten = pics.slice(0, 10);
  const slots = ten.map((_, k) => ({ label: `${k + 1}`, color: k ? "#000a" : "#ffc53d" }));
  return <Board one pics={ten} slots={slots} title="Where does this one go?" onLock={(o) => end(<Winner pic={ten[o[0]]} title="Your number one"><Strip rows={o.slice(1).map((p, k) => ({ pic: ten[p], label: k + 2 }))} /></Winner>)} />;
}

const FATE = [{ label: "Fuck", color: "#ff3d7f" }, { label: "Marry", color: "#ffc53d" }, { label: "Kill", color: "#5b6078" }];
function Fmk({ pics, end }: { pics: Pic[]; end: (e: ReactNode) => void }) {
  const rounds = Math.min(5, Math.floor(pics.length / 3));
  const [all, setAll] = useState<number[][]>([]);
  const [fate, setFate] = useState<(number | null)[]>([null, null, null]);
  const three = pics.slice(all.length * 3, all.length * 3 + 3);
  const ready = !fate.includes(null);
  const give = (who: number, what: number) => {
    const next = [...fate];
    const before = next.indexOf(what);
    // Taken already: the two trade places.
    if (before >= 0) next[before] = next[who];
    next[who] = before === who ? null : what;
    // Only one left means only one choice.
    if (next.filter((x) => x === null).length === 1 && before < 0) next[next.indexOf(null)] = [0, 1, 2].find((x) => !next.includes(x))!;
    play("pick", 1.1 - what * 0.15); buzz(); setFate(next);
  };
  return (
    <div className="a-fmk">
      {three.map((p, k) => (
        <div key={p.src} className={fate[k] === null ? "" : `f${fate[k]}`}><Photo pic={p} />
          <span>{FATE.map((f, w) => <button key={w} className={fate[k] === w ? "on" : ""} aria-pressed={fate[k] === w} style={fate[k] === w ? { background: f.color } : undefined} onClick={() => give(k, w)}>{f.label}</button>)}</span>
        </div>
      ))}
      <button className="a-btn" disabled={!ready} onClick={() => {
        const next = [...all, fate as number[]];
        if (next.length < rounds) { play("swoosh"); setAll(next); setFate([null, null, null]); return; }
        play("win");
        end(<div className="a-sum"><h1>No regrets?</h1>{next.map((f, r) => <Strip key={r} rows={FATE.map((x, w) => ({ pic: pics[r * 3 + f.indexOf(w)], ...x }))} />)}</div>);
      }}>{ready ? (all.length + 1 < rounds ? `Next three (${all.length + 1}/${rounds})` : "Done") : `Fuck, marry, kill · ${all.length + 1}/${rounds}`}</button>
    </div>
  );
}

function Team({ pics, end }: { pics: Pic[]; end: (e: ReactNode) => void }) {
  const wide = Math.min(4, Math.floor(pics.length / 5));
  const [shop, setShop] = useState(() => pics.slice(0, wide * 5));
  const [team, setTeam] = useState<number[]>([]);
  const [no, setNo] = useState(-1);
  const price = (k: number) => 5 - Math.floor(k / wide);
  const left = 15 - team.reduce((s, k) => s + price(k), 0);
  // The rest of the team still has to be paid for, at a dollar each.
  const canPay = (k: number) => team.length < 5 && price(k) <= left - (4 - team.length);
  const tap = (k: number) => {
    if (team.includes(k)) { play("tap"); return setTeam(team.filter((x) => x !== k)); }
    if (!canPay(k)) { play("drop", 0.7); buzz([20, 40, 20]); setNo(k); setTimeout(() => setNo(-1), 400); return; }
    play("pick"); buzz(); setTeam([...team, k]);
  };
  return (
    <div className="a-team">
      <h2><b>${left}</b> left<small>{team.length}/5 picked</small></h2>
      <div className="a-shop" style={{ gridTemplateColumns: `auto repeat(${wide}, 1fr)` }}>
        {shop.map((p, k) => [k % wide === 0 && <strong key={`p${k}`}>${price(k)}</strong>,
          <button key={p.src} aria-pressed={team.includes(k)} className={`${team.includes(k) ? "in" : !canPay(k) ? "dear" : ""} ${no === k ? "no" : ""}`} onClick={() => tap(k)}><Photo pic={p} /></button>])}
      </div>
      {team.length === 5
        ? <button className="a-btn" onClick={() => { play("win"); const t = [...team].sort((a, b) => a - b); end(<div className="a-sum"><h1>My $15 team</h1><Strip rows={t.map((k) => ({ pic: shop[k], label: `$${price(k)}`, color: "#1f9d55" }))} />{left > 0 && <p>${left} left over. Interesting.</p>}</div>); }}>That's my team</button>
        : <button className="a-btn quiet" onClick={() => { play("roll"); setShop(shuffle(pics).slice(0, wide * 5)); setTeam([]); }}>Shuffle the prices</button>}
    </div>
  );
}

function Last({ pics, end }: { pics: Pic[]; end: (e: ReactNode) => void }) {
  const nine = pics.slice(0, 9);
  const [out, setOut] = useState<number[]>([]);
  const alive = nine.map((_, k) => k).filter((k) => !out.includes(k));
  const cols = alive.length > 6 ? 3 : alive.length > 2 ? 2 : 1;
  return (
    <div className="a-last">
      <h2>{alive.length === 2 ? "One has to go" : "Who leaves?"}<small>{alive.length} left</small></h2>
      <div style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {alive.map((k) => <button key={k} onClick={() => {
          play("drop", 0.7 + out.length * 0.05); buzz(20);
          const gone = [...out, k];
          setOut(gone);
          if (gone.length === nine.length - 1) {
            play("win");
            const last = nine.findIndex((_, x) => !gone.includes(x));
            end(<Winner pic={nine[last]} title="Last one standing"><Strip rows={[...gone].reverse().map((x, n) => ({ pic: nine[x], label: n + 2 }))} /></Winner>);
          }
        }}><Photo pic={nine[k]} /></button>)}
      </div>
      <button className="a-btn quiet" disabled={!out.length} onClick={() => { play("tap"); setOut(out.slice(0, -1)); }}>{out.length ? `Bring back ${nine[out[out.length - 1]].name || "the last one"}` : "Tap someone to send them home"}</button>
    </div>
  );
}

/** Two people, one phone, both ends of it. Every tap pulls. */
function Tug({ pics, end }: { pics: Pic[]; end: (e: ReactNode) => void }) {
  const [n, setN] = useState(0);
  const [pull, setPull] = useState(0);
  const [count, setCount] = useState(3);
  const [score, setScore] = useState([0, 0]);
  const pair = [pics[n * 2], pics[n * 2 + 1]];
  const won = pull >= 100 ? 0 : pull <= -100 ? 1 : null;
  useEffect(() => { if (count <= 0) return; play("tick"); const t = setTimeout(() => setCount(count - 1), 800); return () => clearTimeout(t); }, [count, n]);
  useEffect(() => {
    if (won === null) return;
    play("hot"); buzz([30, 40, 60]);
    const s = score.map((x, k) => x + (k === won ? 1 : 0));
    setScore(s);
    const t = setTimeout(() => {
      if (Math.max(...s) === 2) { play("win"); return end(<Winner pic={pair[won]} title={`${won === 0 ? "Top" : "Bottom"} player wins ${Math.max(...s)}–${Math.min(...s)}`} />); }
      setN(n + 1); setPull(0); setCount(3);
    }, 1600);
    return () => clearTimeout(t);
  }, [won]);
  return (
    <div className="a-tug" style={{ gridTemplateRows: `${50 + Math.max(-100, Math.min(100, pull)) * 0.42}fr ${50 - Math.max(-100, Math.min(100, pull)) * 0.42}fr` }}>
      {pair.map((p, k) => (
        <button key={p.src} className={k === 0 ? "far" : ""} onPointerDown={() => { if (count === 0 && won === null) { play("tap", 0.9 + k * 0.3); setPull((x) => x + (k === 0 ? 7 : -7)); } }}>
          <Photo pic={p} />
          <em>{count > 0 ? (n === 0 ? `Tap fast to defend ${p.name || "this one"}. ${count}` : `${score[k]}–${score[1 - k]} · ${count}`) : won === null ? "TAP TAP TAP" : won === k ? "Won!" : "Lost"}</em>
        </button>
      ))}
    </div>
  );
}

const GAMES: Game[] = [
  { id: "knockout", name: "Knockout", line: "Two in, one stays. Down to a winner.", min: 4, Play: Knockout },
  { id: "fmk", name: "Fuck, Marry, Kill", line: "Three at a time. No skipping.", min: 3, Play: Fmk },
  { id: "team", name: "$15 team", line: "Five picks, fifteen dollars.", min: 10, Play: Team },
  { id: "last", name: "Last one standing", line: "Nine in the room. Send one home at a time.", min: 9, Play: Last },
  { id: "rank", name: "Rank them", line: "One by one. Move them as often as you like.", min: 6, Play: Rank },
  { id: "mini", name: "Mini tier list", line: "Five tiers, only one spot in each.", min: 5, Play: Mini },
  { id: "king", name: "King of the hill", line: "The winner stays. How long can they last?", min: 4, Play: King },
  { id: "tug", name: "Tug of war", line: "Two players, one phone. Tap like mad.", min: 6, Play: Tug },
];

export function Arcade() {
  const [set, setSet] = useState(0);
  const [mine, setMine] = useState<Pic[]>([]);
  const [game, setGame] = useState<Game | null>(null);
  const [run, setRun] = useState<{ key: number; pics: Pic[] }>({ key: 0, pics: [] });
  const [result, setResult] = useState<ReactNode>(null);
  const pics: Pic[] = set < 0 ? mine : (sets[set]?.pics ?? []);
  const start = (g: Game) => { wake(); play("swoosh"); setResult(null); setRun({ key: run.key + 1, pics: shuffle(pics) }); setGame(g); scrollTo(0, 0); };
  if (game) return (
    <main className="arc" key={run.key}>
      <header><button aria-label="Leave" onClick={() => setGame(null)}>✕</button><b>{game.name}</b></header>
      {result ?? <game.Play pics={run.pics} end={setResult} />}
      {result && <footer><button className="a-btn" onClick={() => start(game)}>Again</button><button className="a-btn quiet" onClick={() => setGame(null)}>Another game</button></footer>}
    </main>
  );
  return (
    <main className="arc-menu">
      <h1>Pick your people. Pick a game.</h1>
      <div className="a-sets">
        {sets.map((s, k) => <button key={s.name} aria-pressed={set === k} onClick={() => setSet(k)}><Photo pic={{ ...s.pics[0], name: s.name }} /></button>)}
        <label className={set < 0 ? "on" : ""}><input type="file" accept="image/*" multiple onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          if (!files.length) return;
          mine.forEach((p) => URL.revokeObjectURL(p.src));
          setMine(files.map((f) => ({ name: nameFrom(f.name), src: URL.createObjectURL(f), at: "50% 25%" })));
          setSet(-1);
        }} /><strong>{mine.length ? `My ${mine.length} photos` : "+ My photos"}</strong><small>They stay on this phone</small></label>
      </div>
      <div className="a-games">
        {GAMES.map((g, k) => { const short = pics.length < g.min; return <button key={g.id} disabled={short} onClick={() => start(g)}>{pics.length > 0 && <Photo pic={{ ...pics[(k * 2 + 1) % pics.length], name: "" }} />}<span><b>{g.name}</b><small>{short ? `Needs ${g.min} photos` : g.line}</small></span></button>; })}
      </div>
      {set >= 0 && <details><summary>Photo credits</summary><ul>{sets.flatMap((s) => s.pics).map((p) => <li key={p.src}><a href={p.page} rel="noreferrer">{p.name}</a>: {p.by}, {p.licence}</li>)}</ul></details>}
    </main>
  );
}

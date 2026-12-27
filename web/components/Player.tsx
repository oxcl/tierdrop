"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { api } from "@/lib/api";
import { BLITZ_MS, TIERS, next, progress, rng, type GameId, type Question, type Round, type RoundGame } from "@/lib/engine";
import { GAME_INFO } from "@/lib/games";
import { buzz, muted, play, setMuted, wake } from "@/lib/sound";
import type { Item, List } from "@/lib/types";
import { Drip, Sticker, type Mood } from "./bits";

/** `share` is how much of the crowd picked the first of two items, 0..1, or null while too few have voted. */
type GameProps = { items: Item[]; share: number | null; onAnswer: (a: number[]) => void };
type Say = { mood: Mood; text: string } | null;
export type Card = { n: number; q: Question; intro: boolean };

const seenBefore = () => { try { return new Set<string>(JSON.parse(localStorage.getItem("seen") ?? "[]")); } catch { return new Set<string>(); } };

/** Whether this game's intro still has to be shown. Remembers the answer. */
export function firstTime(g: RoundGame): boolean {
  const known = seenBefore();
  if (g === "final" || known.has(g)) return false;
  try { localStorage.setItem("seen", JSON.stringify([...known, g])); } catch {}
  return true;
}

/** Number keys and arrows press the matching answer. */
export function useKeys() {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      // A held key must not answer the next cards too, and nothing behind the leave dialog may react.
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).tagName === "INPUT" || document.querySelector("dialog[open]")) return;
      const at = /^[1-9]$/.test(e.key) ? e.key : e.key === "ArrowLeft" || e.key === "ArrowUp" ? "1" : e.key === "ArrowRight" || e.key === "ArrowDown" ? "2" : "";
      const button = at && document.querySelector<HTMLButtonElement>(`.stage:last-of-type:not([inert]) [data-key="${at}"]:not(:disabled)`);
      if (button) { e.preventDefault(); wake(); button.click(); }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
}

export function Player({ list, vs }: { list: List; vs?: string }) {
  const router = useRouter();
  const [rand] = useState(() => rng((Math.random() * 2 ** 31) | 0));
  const [rounds, setRounds] = useState<Round[]>([]);
  // The previous card stays underneath while the next stage opens over it.
  const [cards, setCards] = useState<Card[]>([]);
  const [say, setSay] = useState<Say>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [quiet, setQuiet] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const from = useRef("50% 60%");
  const busy = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const n = list.items.length;
  const later = (fn: () => void, ms: number) => timers.current.push(setTimeout(fn, ms));

  const deal = useCallback((q: Question, k: number) => {
    const intro = firstTime(q.g);
    setCards((old) => [...old.slice(-1), { n: k, q, intro }]);
    play("swoosh");
  }, []);

  useEffect(() => {
    setQuiet(muted());
    const q = next(n, list.games, [], rand);
    setCards([]);
    if (q) deal(q, 0);
    const all = timers.current;
    return () => all.forEach(clearTimeout);
  }, [n, list.games, rand, deal]);

  useKeys();

  const save = (all: Round[]) => {
    setError("");
    setSaving(true);
    api("/plays", "POST", { listId: list.id, rounds: all, vs }).then(({ id }) => router.replace(`/r/${id}?new=1`), (e) => setError(e.message));
  };
  const answer = (card: Card, a: number[]) => {
    if (busy.current) return;
    busy.current = true;
    const round = { ...card.q, a };
    const all = [...rounds, round];
    const reply = react(list, round);
    setRounds(all);
    buzz();
    if (reply) later(() => { setSay(reply); play(reply.mood === "wow" ? "hot" : reply.mood === "cry" ? "slow" : "tap"); }, 260);
    later(() => {
      setSay(null);
      busy.current = false;
      const q = next(n, list.games, all, rand);
      if (q) deal(q, all.length);
      else save(all);
    }, reply ? 1750 : card.q.g === "king" ? 1400 : 750);
  };
  const quit = () => (rounds.length ? setLeaving(true) : router.push(`/l/${list.id}`));
  const done = progress(n, rounds);
  const top = cards.at(-1);
  return (
    <main className="play" onPointerDownCapture={(e) => { wake(); from.current = `${e.clientX}px ${e.clientY}px`; }}>
      {cards.map((c) => (
        <Stage key={c.n} card={c} live={c === top && !saving} from={from.current} items={c.q.i.map((k) => list.items[k])} share={crowdShare(list, c.q.i)} onAnswer={(a) => answer(c, a)} />
      ))}
      {saving && (
        <section className="stage s-final wait" style={{ "--from": from.current } as CSSProperties}>
          <Drip mood={error ? "cry" : "wow"} size={170} />
          <h1>{error || "Adding it all up…"}</h1>
          {error && <button className="btn sun" onClick={() => save(rounds)}>Try again</button>}
        </section>
      )}
      <header className={`playbar on-${saving ? "final" : top?.q.g}`}>
        <button className="x" onClick={quit} aria-label="Quit"><X /></button>
        <div className="bar" role="progressbar" aria-label="Progress" aria-valuenow={Math.round(done * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${Math.max(6, done * 100)}%` }} /></div>
        <button className="x" onClick={() => { setMuted(!quiet); setQuiet(!quiet); wake(); }} aria-label="Sound" aria-pressed={!quiet}><Speaker off={quiet} /></button>
      </header>
      <div className={`say ${say ? "on" : ""}`} role="status">{say && <><Drip mood={say.mood} size={84} /><strong>{say.text}</strong></>}</div>
      {leaving && <Leave onStay={() => setLeaving(false)} onGo={() => router.push(`/l/${list.id}`)} />}
    </main>
  );
}

export function Leave({ onStay, onGo, text = "Your picks so far will be lost." }: { onStay: () => void; onGo: () => void; text?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} className="ask" onClose={onStay}>
      <Drip mood="cry" size={96} /><h2>Leaving already?</h2><p>{text}</p>
      <button className="btn" onClick={onStay} autoFocus>Keep playing</button><button className="link" onClick={onGo}>Leave</button>
    </dialog>
  );
}

export const X = () => <svg viewBox="0 0 20 20" width="20" aria-hidden="true"><path d="m3 3 14 14M17 3 3 17" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" /></svg>;
export const Speaker = ({ off }: { off: boolean }) => (
  <svg viewBox="0 0 24 24" width="24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 9v6h4l5 4V5L8 9Z" fill="currentColor" />{off ? <path d="m17 9 5 6m0-6-5 6" /> : <path d="M17 9q2.5 3 0 6M20 6q5 6 0 12" />}
  </svg>
);

export function Stage({ card, live, from, items, share, onAnswer }: { card: Card; live: boolean; from: string; items: Item[]; share: number | null; onAnswer: (a: number[]) => void }) {
  const { g } = card.q;
  const [intro, setIntro] = useState(card.intro && g !== "final");
  useEffect(() => {
    if (!intro) return;
    const t = setTimeout(() => setIntro(false), 1500);
    return () => clearTimeout(t);
  }, [intro]);
  const Game = GAMES_UI[g];
  // Moves focus to the new question, so keyboards and screen readers follow along.
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const target = live && box.current?.querySelector<HTMLElement>("h1");
    if (!target) return;
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }, [live, intro]);
  return (
    <section ref={box} className={`stage s-${g}`} style={{ "--from": from } as CSSProperties} inert={!live}>
      {intro ? (
        <button className="intro" onClick={() => setIntro(false)}>
          <Sticker item={{ name: "", emoji: GAME_INFO[g as GameId].icon, image: null }} />
          <h1>{GAME_INFO[g as GameId].name}</h1>
          <p>{GAME_INFO[g as GameId].blurb}</p>
        </button>
      ) : <Game items={items} share={share} onAnswer={onAnswer} />}
    </section>
  );
}

function crowdShare(list: List, i: number[]): number | null {
  if (i.length !== 2) return null;
  const [x, y] = i;
  const vote = list.votes.find(([a, b]) => a === Math.min(x, y) && b === Math.max(x, y));
  if (!vote || vote[3] < 5) return null;
  return (x < y ? vote[2] : vote[3] - vote[2]) / vote[3];
}

/** What the crowd thinks of a head-to-head pick. Silent until enough people have weighed in. */
function react(list: List, { g, i, a }: Round): Say {
  if (g === "blitz" && a[0] < 0) return { mood: "cry", text: "Too slow! That's a draw." };
  if (g !== "tug" && g !== "duel" && g !== "blitz") return null;
  if (g === "tug" && Math.abs(a[0]) < 8) return { mood: "smug", text: "On the fence? Fair enough." };
  const pick = g === "tug" ? (a[0] < 0 ? 0 : 1) : a[0];
  const first = crowdShare(list, i);
  if (first === null) return null;
  const share = Math.round(100 * (pick ? 1 - first : first));
  if (share === 0) return { mood: "wow", text: "Hot take! Nobody else picked that" };
  if (share <= 30) return { mood: "wow", text: `Hot take! Only ${share}% agree` };
  if (share >= 70) return { mood: "happy", text: `${share}% picked that too` };
  return { mood: "smug", text: `Close call: ${share}% are with you` };
}

// --- shared game parts ------------------------------------------------------------------------

const Tag = ({ children }: { children: ReactNode }) => <span className="nametag">{children}</span>;

/** Two halves of the screen. After a pick the split moves to show the crowd, or simply backs the winner. */
function Split({ items, share, won, onPick, mark, badge }: { items: Item[]; share: number | null; won: number | null; onPick: (k: number) => void; mark: string; badge: ReactNode }) {
  const settled = won !== null && won >= 0;
  const split = !settled ? 50 : share !== null ? 35 + share * 30 : won === 0 ? 66 : 34;
  return (
    <div className={`split ${settled ? "settled" : ""} ${settled && share !== null ? "crowded" : ""}`} style={{ "--split": `${split}%` } as CSSProperties}>
      {items.map((x, k) => (
        <button key={x.name} data-key={k + 1} className={`half h${k} ${won === k ? "won" : ""} ${won !== null && won !== k ? "lost" : ""}`} disabled={won !== null} onClick={() => onPick(k)} aria-label={x.name}>
          <span className="hold">
            <Sticker item={x} /><Tag>{x.name}</Tag>
            {settled && share !== null && <b className="pct">{Math.round(100 * (k ? 1 - share : share))}%</b>}
          </span>
          {won === k && <span className="mark"><Sticker item={{ name: "", emoji: mark, image: null }} /></span>}
        </button>
      ))}
      <span className="vs">{badge}</span>
    </div>
  );
}

/** Lets a sticker be dragged onto any [data-drop] element in the same stage. */
function useDrag(onDrop: (k: number) => void) {
  const [over, setOver] = useState<number | null>(null);
  const bind = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      const el = e.currentTarget;
      const start = [e.clientX, e.clientY];
      el.setPointerCapture(e.pointerId);
      const find = (x: number, y: number) => {
        const hit = [...el.closest(".stage")!.querySelectorAll<HTMLElement>("[data-drop]")].find((d) => {
          const r = d.getBoundingClientRect();
          return x >= r.left && x <= r.right && y >= r.top - 4 && y <= r.bottom + 4;
        });
        return hit ? +hit.dataset.drop! : null;
      };
      let last: number | null = null;
      const move = (m: PointerEvent) => {
        el.style.transition = "none";
        el.style.transform = `translate(${m.clientX - start[0]}px, ${m.clientY - start[1]}px) scale(.8) rotate(-6deg)`;
        el.classList.add("dragging");
        const now = find(m.clientX, m.clientY);
        if (now !== last) { last = now; setOver(now); if (now !== null) { play("tick"); buzz(6); } }
      };
      const end = (ok: boolean) => {
        el.removeEventListener("pointermove", move);
        el.removeEventListener("pointerup", up);
        el.removeEventListener("pointercancel", cancel);
        el.style.transition = el.style.transform = "";
        el.classList.remove("dragging");
        setOver(null);
        if (ok && last !== null) onDrop(last);
      };
      const up = () => end(true);
      const cancel = () => end(false);
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerup", up);
      el.addEventListener("pointercancel", cancel);
    },
  };
  return { over, bind };
}

// --- the games --------------------------------------------------------------------------------

function useSplitPick(onAnswer: (a: number[]) => void) {
  const [won, setWon] = useState<number | null>(null);
  return [won, (k: number) => { if (won === null) { setWon(k); play("pick"); onAnswer([k]); } }] as const;
}

function Duel({ items, share, onAnswer }: GameProps) {
  const [won, pick] = useSplitPick(onAnswer);
  return <><h1>Which one wins?</h1><Split items={items} share={share} won={won} onPick={pick} mark="✅" badge="VS" /></>;
}

function Final({ items, onAnswer }: GameProps) {
  const [won, pick] = useSplitPick(onAnswer);
  return <><h1>For the crown</h1><Split items={items} share={null} won={won} onPick={pick} mark="👑" badge="VS" /></>;
}

function Blitz({ items, share, onAnswer }: GameProps) {
  const [won, setWon] = useState<number | null>(null);
  const [left, setLeft] = useState(3);
  const start = useRef(0);
  const finish = useRef((_: number) => {});
  finish.current = (k) => {
    if (won !== null) return;
    setWon(k);
    if (k >= 0) play("pick", 1.15);
    onAnswer([k, Math.min(BLITZ_MS, Math.max(0, Math.round(performance.now() - start.current)))]);
  };
  useEffect(() => {
    start.current = performance.now();
    play("tick");
    const t = [1, 2].map((s) => setTimeout(() => { setLeft(3 - s); play("tick", 1 + s * 0.25); }, (s * BLITZ_MS) / 3));
    t.push(setTimeout(() => finish.current(-1), BLITZ_MS));
    return () => t.forEach(clearTimeout);
  }, []);
  return (
    <>
      <h1>Quick! Which one?</h1>
      <Split items={items} share={share} won={won} onPick={(k) => finish.current(k)} mark="⚡" badge={
        <><svg viewBox="0 0 100 100" className={`ring ${won !== null ? "stop" : ""}`} aria-hidden="true"><circle cx="50" cy="50" r="42" pathLength="100" style={{ animationDuration: `${BLITZ_MS}ms` }} /></svg><span key={left}>{won === -1 ? 0 : won === null ? left : "!"}</span></>
      } />
    </>
  );
}

function King({ items, onAnswer }: GameProps) {
  const [champ, setChamp] = useState(0);
  const [picks, setPicks] = useState<number[]>([]);
  const step = Math.min(picks.length + 1, 3);
  const over = picks.length === 3;
  const pick = (took: number) => {
    if (over) return;
    const all = [...picks, took];
    if (took) setChamp(step);
    setPicks(all);
    play(took ? "drop" : "pick");
    buzz();
    if (all.length === 3) onAnswer(all);
  };
  return (
    <>
      <h1>{over ? `The hill belongs to ${items[champ].name}!` : "Who holds the hill?"}</h1>
      <div className={`hill ${over ? "over" : ""}`}>
        <button key={champ} data-key={1} className={`champ ${picks.length && champ ? "climb" : ""}`} disabled={over} onClick={() => pick(0)} aria-label={`${items[champ].name}, the champion`}>
          <span className="crown"><Sticker item={{ name: "", emoji: "👑", image: null }} /></span>
          <Sticker item={items[champ]} /><Tag>{items[champ].name}</Tag>
        </button>
        {!over && (
          <button key={`c${step}`} data-key={2} className="rival" onClick={() => pick(1)} aria-label={`${items[step].name}, the challenger`}>
            <Sticker item={items[step]} /><Tag>{items[step].name}</Tag>
          </button>
        )}
        <p className="pips" aria-label={`Challenger ${step} of 3`}>{[0, 1, 2].map((k) => <i key={k} className={k < picks.length ? "done" : k === picks.length ? "now" : ""} />)}</p>
      </div>
    </>
  );
}

function Best({ items, onAnswer }: GameProps) {
  const [best, setBest] = useState<number | null>(null);
  const [worst, setWorst] = useState<number | null>(null);
  const tap = (k: number) => {
    if (worst !== null) return;
    if (best === null) { setBest(k); play("pick"); buzz(); }
    else if (best === k) { setBest(null); play("tap"); }
    else { setWorst(k); play("drop", 0.8); onAnswer([best, k]); }
  };
  return (
    <div className={`bestbox ${best === null ? "" : "gloom"}`}>
      <h1>{best === null ? "Tap the one you love" : "Now lose one"}</h1>
      <div className="four">
        {items.map((x, k) => (
          <button key={x.name} data-key={k + 1} className={best === k ? "loved" : worst === k ? "binned" : ""} onClick={() => tap(k)} aria-pressed={best === k}>
            <Sticker item={x} /><Tag>{x.name}</Tag>
            {best === k && <span className="mark"><Sticker item={{ name: "", emoji: "💘", image: null }} /></span>}
          </button>
        ))}
      </div>
    </div>
  );
}

function Tug({ items, onAnswer }: GameProps) {
  const [v, setV] = useState(0);
  const [done, setDone] = useState(false);
  const notch = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const strength = Math.abs(v);
  const winner = items[v < 0 ? 0 : 1].name;
  const words = strength < 8 ? "Dead even" : strength < 35 ? "By a hair" : strength < 75 ? "For sure" : "No contest!";
  const set = (x: number) => {
    if (done) return;
    setV(x);
    const at = Math.round(x / 12);
    if (at !== notch.current) { notch.current = at; play("tick", 0.8 + Math.abs(x) / 130); buzz(4); }
  };
  const drag = (e: React.PointerEvent) => {
    if (e.type === "pointerdown") e.currentTarget.setPointerCapture(e.pointerId);
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = box.current!.getBoundingClientRect();
    set(Math.round(Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) / 0.36)) * 100));
  };
  return (
    <>
      <h1>Pull your favourite</h1>
      <div className="field" ref={box} style={{ "--v": v / 100 } as CSSProperties} onPointerDown={drag} onPointerMove={drag}>
        <div className="ref"><span className="bubble">{strength < 8 ? words : <>{winner}.<br />{words}</>}</span><Drip mood={strength < 8 ? "smug" : strength > 74 ? "wow" : "happy"} size={86} look={v / 100} /></div>
        <span className="pit" />
        <span className="line"><i><svg viewBox="0 0 40 24" width="40" aria-hidden="true"><path d="M13 3 4 12l9 9M27 3l9 9-9 9" fill="none" stroke="#20253a" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" /></svg></i></span>
        {items.map((x, k) => <span key={x.name} className={`puller p${k}`} style={{ "--pull": (k ? v : -v) / 100 } as CSSProperties}><Sticker item={x} /><Tag>{x.name}</Tag></span>)}
        <input type="range" min={-100} max={100} step={5} value={v} disabled={done} onChange={(e) => set(+e.target.value)} aria-label={`${items[0].name} or ${items[1].name}`} aria-valuetext={strength < 8 ? words : `${winner}, ${words}`} />
      </div>
      <button className="btn sun lock" disabled={done} onClick={() => { setDone(true); play("pick"); onAnswer([v]); }}>{strength < 8 ? "Call it even" : "Lock it in"}</button>
    </>
  );
}

const Subject = ({ item, bind, gone, note }: { item: Item; bind: object; gone: boolean; note?: string }) => (
  <div className={`subject ${gone ? "gone" : ""}`}><span className="grab" {...bind}><Sticker item={item} /></span><span><Tag>{item.name}</Tag>{note && <small>{note}</small>}</span></div>
);

function Slot({ items, onAnswer }: GameProps) {
  const [gap, setGap] = useState<number | null>(null);
  const put = (k: number) => { if (gap === null) { setGap(k); play("drop"); onAnswer([k]); } };
  const { over, bind } = useDrag(put);
  const [x, ...ladder] = items;
  const rung = (item: Item, mine = false) => <div className={`rung ${mine ? "mine" : ""}`}><Sticker item={item} /><strong>{item.name}</strong></div>;
  return (
    <>
      <h1>Squeeze it in</h1>
      <Subject item={x} bind={bind} gone={gap !== null} />
      <div className="ladder">
        {[0, 1, 2, 3].map((k) => (
          <div key={k} className="step">
            {gap === k ? rung(x, true) : (
              <button data-key={k + 1} data-drop={k} className={`gap ${over === k ? "over" : ""}`} disabled={gap !== null} onClick={() => put(k)}
                aria-label={k === 0 ? `Better than ${ladder[0].name}` : k === 3 ? `Worse than ${ladder[2].name}` : `Between ${ladder[k - 1].name} and ${ladder[k].name}`}>
                {k === 0 ? "Best of the lot" : k === 3 ? "Worst of the lot" : "Here"}
              </button>
            )}
            {k < 3 && rung(ladder[k])}
          </div>
        ))}
      </div>
    </>
  );
}

function Tier({ items, onAnswer }: GameProps) {
  const [t, setT] = useState<number | null>(null);
  const put = (k: number) => { if (t === null) { setT(k); play("drop", 1.2 - k * 0.12); onAnswer([k]); } };
  const { over, bind } = useDrag(put);
  return (
    <>
      <h1>Which tier? Go with your gut</h1>
      <Subject item={items[0]} bind={bind} gone={t !== null} />
      <div className="shelves">
        {TIERS.map((name, k) => (
          <button key={name} data-key={k + 1} data-drop={k} className={`${over === k || t === k ? "over" : ""} ${t !== null && t !== k ? "off" : ""}`} disabled={t !== null} onClick={() => put(k)}>
            <b className={`t${k}`}>{name}</b><span>{["Legendary", "Great", "Fine", "Meh", "Nope"][k]}</span>{t === k && <Sticker item={items[0]} />}
          </button>
        ))}
      </div>
    </>
  );
}

function Blind({ items, onAnswer }: GameProps) {
  const [slots, setSlots] = useState<number[]>([]);
  const at = slots.length;
  const put = (s: number) => {
    if (at >= 5 || slots.includes(s)) return;
    const all = [...slots, s];
    setSlots(all);
    play("drop", 1.2 - s * 0.08);
    buzz();
    if (all.length === 5) onAnswer(all);
  };
  const { over, bind } = useDrag(put);
  return (
    <>
      <h1>{at < 5 ? "Place it. No take-backs" : "Locked in!"}</h1>
      {at < 5 ? <Subject key={at} item={items[at]} bind={bind} gone={false} note={at === 4 ? "Last one" : `${4 - at} more to come`} /> : <div className="subject" />}
      <div className="shelves slots">
        {[0, 1, 2, 3, 4].map((s) => {
          const k = slots.indexOf(s);
          return k >= 0
            ? <div key={s} className="filled"><b>{s + 1}</b><Sticker item={items[k]} /><strong>{items[k].name}</strong></div>
            : <button key={s} data-key={s + 1} data-drop={s} className={over === s ? "over" : ""} onClick={() => put(s)} aria-label={`Put it at number ${s + 1}`}><b>{s + 1}</b><span>{s === 0 ? "The best" : s === 4 ? "The worst" : ""}</span></button>;
        })}
      </div>
    </>
  );
}

const GAMES_UI: Record<GameId | "final", (p: GameProps) => ReactNode> = { duel: Duel, tug: Tug, best: Best, slot: Slot, tier: Tier, king: King, blitz: Blitz, blind: Blind, final: Final };

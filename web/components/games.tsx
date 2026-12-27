import { type CSSProperties, type PointerEvent as Touch, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { GOLD, burst, jolt } from "@/lib/fx";
import { ASKS, FATE, askFrom, type GameId, TIERS, WHEEL, gameOf } from "@/lib/games";
import { shuffle } from "@/lib/mix";
import { buzz, play } from "@/lib/sound";
import type { Pic } from "@/lib/types";
import { Photo, Photos } from "./photo";

/** Every game ends with who came out how. What the number means is in lib/games.ts. */
export type Row = [Pic, number];
/** `dealt` is for a game that ends with other photos, or another order, than it was given. */
type End = (rows: Row[], dealt?: Pic[]) => void;
/** `fixed`: the photos have to stay as dealt, because a friend got the same ones. */
type Playing = { pics: Pic[]; end: End; fixed?: boolean };

// --- two at a time ------------------------------------------------------------------------------

/**
 * Two photos that fill the screen. The pick grows and pushes the other one off. Then the next pair closes over it,
 * or, when the winner `stays`, it makes room for the next challenger. `round` is announced when it changes.
 * `heat` goes from 0 to 1 as the game nears its end, and everything gets louder with it.
 */
function Versus({ pair, note, onPick, badge, stays, round, heat }: { pair: [Pic, Pic]; note: string; onPick: (k: number) => void; badge?: ReactNode[]; stays?: boolean; round?: string; heat: number }) {
  const [won, setWon] = useState<number | null>(null);
  const [before, setBefore] = useState<{ n: number; pic: Pic | null; round?: string }>({ n: 0, pic: null, round });
  const latest = useRef(onPick);
  latest.current = onPick;
  useEffect(() => {
    if (won === null) return;
    const t = setTimeout(() => { setBefore({ n: before.n + 1, pic: pair[won], round }); setWon(null); latest.current(won); }, 640);
    return () => clearTimeout(t);
  }, [won]);
  const last = heat >= 1;
  const pick = (k: number, el: Element) => {
    play("pick", 0.9 + heat * 0.45);
    buzz(last ? [30, 30, 60] : 12 + Math.round(heat * 14));
    burst(last ? GOLD : ["#fff", "#ffc53d", "#ff3d7f"], 0.9 + heat * 1.3);
    jolt(el.parentElement, 5 + heat * 9);
    setWon(k);
  };
  const announce = before.n > 0 && before.round !== round ? round : undefined;
  return (
    <div className={`a-vs ${stays ? "stays" : "closes"} ${before.n ? "" : "first"} ${announce ? "a-round" : ""} ${last ? "a-last-one" : ""}`}>
      {!stays && before.pic && won === null && <div className="under"><Photos pic={before.pic} /></div>}
      {announce && won === null && <h2 key={announce}>{announce}</h2>}
      {pair.map((p, k) => (
        <button key={stays ? p.src : `${before.n}-${k}`} className={won === null ? "" : won === k ? "a-won" : "a-lost"} disabled={won !== null} onClick={(e) => pick(k, e.currentTarget)}><Photos pic={p}>{badge?.[k]}</Photos></button>
      ))}
      <em key={note} className={won === null ? "" : "gone"}>{note}</em>
      <span className="a-heat" style={{ "--heat": heat } as CSSProperties} />
    </div>
  );
}

function Knockout({ pics, end }: Playing) {
  const [round, setRound] = useState(() => pics.slice(0, 2 ** Math.min(4, Math.floor(Math.log2(pics.length)))));
  const [through, setThrough] = useState<Pic[]>([]);
  const [out, setOut] = useState<Pic[]>([]);
  const k = through.length * 2;
  const name = round.length === 2 ? "Final" : round.length === 4 ? "Semi-final" : round.length === 8 ? "Quarter-final" : `Round of ${round.length}`;
  // Every round takes one fewer decision than it has photos.
  const total = round.length + out.length - through.length - 1;
  return <Versus heat={total > 1 ? out.length / (total - 1) : 1} round={name} pair={[round[k], round[k + 1]]} note={round.length === 2 ? name : `${name} · ${k / 2 + 1}/${round.length / 2}`} onPick={(w) => {
    const [win, lose] = [round[k + w], round[k + 1 - w]];
    const beaten = [lose, ...out];
    setOut(beaten);
    if (round.length === 2) { play("win"); return end([[win, 1], ...beaten.slice(0, 3).map((pic, n): Row => [pic, n ? 3 : 2])]); }
    if (k + 2 === round.length) { play("swoosh"); setRound(shuffle([...through, win])); setThrough([]); } else setThrough([...through, win]);
  }} />;
}

function King({ pics, end }: Playing) {
  const [pair, setPair] = useState<[Pic, Pic]>([pics[0], pics[1]]);
  const [king, setKing] = useState(-1);
  const [n, setN] = useState(2);
  const [streak, setStreak] = useState(0);
  const [reigns, setReigns] = useState<{ pic: Pic; n: number }[]>([]);
  const crown = (k: number) => (k === king ? <i key="c" className={`a-crown ${streak > 2 ? "hot" : ""}`}>{streak > 2 ? "🔥" : "👑"} {streak} in a row</i> : null);
  return <Versus stays heat={(n - 2) / Math.max(1, pics.length - 2)} pair={pair} badge={[crown(0), crown(1)]} note={king < 0 ? "Who starts on the throne?" : `${pics.length - n + 1} left to face`} onPick={(w) => {
    const held = w === king;
    const now = held ? streak + 1 : 1;
    const past = held || king < 0 ? reigns : [...reigns, { pic: pair[king], n: streak }];
    // Holding on for long gets a cheer, and so does ending it.
    if ((!held && streak > 2) || (held && now % 5 === 0) || now === 3) { play("hot"); burst(["#ff9a3d", "#ffc53d", "#ff3d3d"], 2.4, { x: innerWidth / 2, y: innerHeight / 2 }); }
    if (n >= pics.length) {
      play("win");
      return end([[pair[w], now], ...past.sort((a, b) => b.n - a.n).slice(0, 5).map((r): Row => [r.pic, r.n])]);
    }
    const next: [Pic, Pic] = [...pair];
    next[1 - w] = pics[n];
    setPair(next); setKing(w); setN(n + 1); setStreak(now); setReigns(past);
  }} />;
}

// --- arranging ----------------------------------------------------------------------------------

/** Lets anything marked data-pic be dragged onto anything marked data-slot. A plain tap stays a tap. */
function useDrag(onDrop: (pic: number, slot: number, onto: number | null, from: DOMRect) => void) {
  const [ghost, setGhost] = useState<{ pic: number; x: number; y: number } | null>(null);
  const start = useRef<{ pic: number; x: number; y: number; on: boolean } | null>(null);
  const moved = useRef(false);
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
      onPointerUp: (e: Touch) => { const s = start.current; start.current = null; setGhost(null); if (!s?.on) return;
        const under = document.elementFromPoint(e.clientX, e.clientY);
        const slot = (under?.closest("[data-slot]") as HTMLElement | null)?.dataset.slot;
        const onto = (under?.closest("[data-pic]") as HTMLElement | null)?.dataset.pic;
        if (slot) onDrop(s.pic, Number(slot), onto ? Number(onto) : null, new DOMRect(e.clientX - 60, e.clientY - 90, 120, 150));
      },
      onPointerCancel: () => { start.current = null; setGhost(null); },
    },
  };
}

/** Photos in slots slide from where they last were to where they are now, instead of jumping. */
function useSlide(state: unknown) {
  const box = useRef<HTMLDivElement>(null);
  const old = useRef(new Map<number, DOMRect>());
  useLayoutEffect(() => {
    const now = new Map<number, DOMRect>();
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Whatever is only on show comes first, so that a photo's own slot wins.
    for (const el of box.current!.querySelectorAll<HTMLElement>(".a-hero[data-pic]")) now.set(Number(el.dataset.pic), el.getBoundingClientRect());
    for (const el of box.current!.querySelectorAll<HTMLElement>("[data-slot][data-pic], [data-slot] [data-pic]")) {
      const id = Number(el.dataset.pic);
      const photo = el.querySelector<HTMLElement>(".ph")!;
      const [a, b] = [old.current.get(id), el.getBoundingClientRect()];
      now.set(id, b);
      if (!a || calm || (Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2)) continue;
      photo.animate([
        { transformOrigin: "0 0", transform: `translate(${a.x - b.x}px, ${a.y - b.y}px) scale(${a.width / b.width}, ${a.height / b.height})`, zIndex: 4 },
        { transformOrigin: "0 0", transform: "none", zIndex: 4 },
      ], { duration: 340, easing: "cubic-bezier(.22, 1, .36, 1)" });
    }
    old.current = now;
  }, [state]);
  return { box, from: (pic: number, rect: DOMRect) => old.current.set(pic, rect) };
}

/** One by one into numbered places, moved around as often as you like, until it's locked in. */
function Rank({ pics, end }: Playing) {
  const ten = pics.slice(0, 10);
  const [put, setPut] = useState<(number | null)[]>(() => ten.map(() => null));
  const [picked, setPicked] = useState<number | null>(null);
  const hand = ten.map((_, k) => k).filter((k) => !put.includes(k));
  const held = picked ?? hand[0] ?? null;
  const { box, from } = useSlide(put);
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
    play("drop", 0.9 + put.filter((p) => p !== null).length * 0.04); buzz();
    burst(slot ? ["#fff", "#ffc53d"] : GOLD, slot ? 0.6 : 1.5);
    setPut(next); setPicked(null);
  };
  const { ghost, moved, bind } = useDrag((pic, slot, _, rect) => { from(pic, rect); place(pic, slot); });
  const show = held ?? put[0]!;
  const done = !hand.length;
  return (
    <div className="a-board" ref={box} {...bind}>
      <h2>{done ? "Happy with it? Move anything around." : "Where does this one go?"}</h2>
      <div className="a-hero" data-pic={show}><Photos key={show} pic={ten[show]} />{hand.length > 1 && <em>{hand.length - 1} more to come</em>}</div>
      <div className="a-places" style={{ gridTemplateColumns: `repeat(${Math.min(5, ten.length)}, 1fr)` }}>
        {ten.map((_, k) => {
          const p = put[k];
          return (
            <button key={k} data-slot={k} data-pic={p ?? undefined} className={p !== null && p === picked ? "held" : ""} aria-label={`${k + 1}${p === null ? "" : `: ${ten[p].name}`}`} onClick={() => {
              if (moved.current) return;
              if (picked !== null) return picked === p ? setPicked(null) : place(picked, k);
              if (held !== null) return place(held, k);
              if (p !== null) { play("tap"); setPicked(p); }
            }}>
              <i className={k ? "" : "first"}>{k + 1}</i>{p !== null && <Photo pic={ten[p]} />}
            </button>
          );
        })}
      </div>
      <button className="a-btn" disabled={!done} onClick={() => { play("win"); end(put.map((p, k) => [ten[p!], k + 1])); }}>{done ? "Lock it in" : `${ten.length - hand.length} of ${ten.length}`}</button>
      {ghost && <div className="a-ghost" style={{ left: ghost.x, top: ghost.y }}><Photo pic={ten[ghost.pic]} /></div>}
    </div>
  );
}

const TRAY = TIERS.length;
/** A real tier list, only short. Any number of people fit in a tier. */
function Mini({ pics, end }: Playing) {
  const some = pics.slice(0, 8);
  const [put, setPut] = useState<number[][]>(() => TIERS.map(() => []));
  const [picked, setPicked] = useState<number | null>(null);
  const hand = some.map((_, k) => k).filter((k) => !put.some((t) => t.includes(k)));
  const held = picked ?? hand[0] ?? null;
  const { box, from } = useSlide(put);
  /** Goes in front of `onto`, or at the end. The tray takes people back. */
  const place = (pic: number, tier: number, onto: number | null = null) => {
    if (onto === pic) return setPicked(null);
    const next = put.map((t) => t.filter((x) => x !== pic));
    if (tier < TRAY) { const at = onto === null ? -1 : next[tier].indexOf(onto); next[tier].splice(at < 0 ? next[tier].length : at, 0, pic); }
    play(tier < TRAY ? "drop" : "tap", 1.15 - tier * 0.07); buzz();
    if (tier < TRAY) { burst([TIERS[tier][1], "#fff"], tier ? 0.7 : 1.5); if (!tier) jolt(box.current, 6); }
    setPut(next); setPicked(null);
  };
  const { ghost, moved, bind } = useDrag((pic, tier, onto, rect) => { from(pic, rect); place(pic, tier, onto); });
  const card = (k: number) => (
    <button key={k} data-pic={k} className={`a-card ${k === held ? "held" : ""}`} onClick={(e) => {
      if (moved.current) return e.stopPropagation();
      // With somebody picked up, a tap anywhere in a tier puts them there.
      if (picked !== null && picked !== k && !hand.includes(k)) return;
      e.stopPropagation(); play("tap"); setPicked(picked === k ? null : k);
    }}><Photo pic={some[k]} /></button>
  );
  return (
    <div className="a-board" ref={box} {...bind}>
      <h2>{!hand.length ? "Drag anyone to change your mind" : held !== null && some[held].name ? <>Where does <b>{some[held].name}</b> go?</> : "Tap a tier"}</h2>
      <div className="a-tiers">
        {TIERS.map(([name, color], t) => (
          <div key={name} data-slot={t} onClick={() => { if (!moved.current && held !== null) place(held, t); }}>
            <button className="a-tier" style={{ background: color }} aria-label={`Put in ${name}`}>{name}</button>{put[t].map(card)}
          </div>
        ))}
      </div>
      <div className={`a-tray ${some.length > 5 ? "" : "few"}`} data-slot={TRAY}>
        {hand.length ? some.map((_, k) => (hand.includes(k) ? card(k) : <span key={k} />))
          : <button className="a-btn" onClick={() => { play("win"); end(put.flatMap((t, tier) => t.map((k): Row => [some[k], tier]))); }}>Lock it in</button>}
      </div>
      {ghost && <div className="a-ghost" style={{ left: ghost.x, top: ghost.y }}><Photo pic={some[ghost.pic]} /></div>}
    </div>
  );
}

/** Asks for one at a time. The last one standing has no say in it. */
function Fmk({ pics, end }: Playing) {
  const rounds = Math.floor(pics.length / 3);
  const [all, setAll] = useState<number[][]>([]);
  // Who gets which fate, by place on the screen.
  const [who, setWho] = useState<(number | null)[]>([null, null, null]);
  const three = pics.slice(all.length * 3, all.length * 3 + 3);
  const asking = who.indexOf(null);
  const done = asking < 0;
  const tap = (k: number, el: Element) => {
    const has = who.indexOf(k);
    // Tapping someone again takes it back, and whoever was left over gets another chance.
    if (has >= 0) { play("tap"); return setWho(who.map((x, f) => (f === has || (done && f === 2) ? null : x))); }
    const next = [...who];
    next[asking] = k;
    const left = [0, 1, 2].filter((x) => !next.includes(x));
    if (left.length === 1) next[next.indexOf(null)] = left[0];
    play(left.length === 1 ? "drop" : "pick", 1 - asking * 0.1); buzz(20); burst([FATE[asking].color, "#fff"], 1.1); jolt(el, 6); setWho(next);
  };
  return (
    <div className="a-fmk">
      <h2 key={`${all.length}-${asking}`}>{done ? "Tap anyone to change your mind" : <>Who would you <b style={{ color: ["#ff5c94", "#ffc53d", "#aab0cc"][asking] }}>{FATE[asking].label.toLowerCase()}</b>?</>}</h2>
      {three.map((p, k) => {
        const f = who.indexOf(k);
        return <button key={p.src} className={f < 0 ? "" : `f${f}`} style={{ animationDelay: `${k * 60}ms` }} onClick={(e) => tap(k, e.currentTarget)}><Photos pic={p}>{f >= 0 && <i key={f} style={{ background: FATE[f].color }}>{FATE[f].label}</i>}</Photos></button>;
      })}
      <button className="a-btn" disabled={!done} onClick={() => {
        const next = [...all, who as number[]];
        if (next.length < rounds) { play("swoosh"); setAll(next); setWho([null, null, null]); return; }
        play("win");
        end(next.flatMap((w, r) => w.map((k, f): Row => [pics[r * 3 + k], f])));
      }}>{done ? (all.length + 1 < rounds ? "Next three" : "Done") : rounds > 1 ? `${all.length + 1} of ${rounds}` : "One each"}</button>
    </div>
  );
}

function Team({ pics, end, fixed }: Playing) {
  const wide = Math.min(4, Math.floor(pics.length / 5));
  const [shop, setShop] = useState(() => pics.slice(0, wide * 5));
  const [team, setTeam] = useState<number[]>([]);
  const [no, setNo] = useState(-1);
  const price = (k: number) => 5 - Math.floor(k / wide);
  const left = 15 - team.reduce((s, k) => s + price(k), 0);
  const canPay = (k: number) => price(k) <= left;
  const tap = (k: number) => {
    if (team.includes(k)) { play("tap"); return setTeam(team.filter((x) => x !== k)); }
    if (!canPay(k)) { play("drop", 0.7); buzz([20, 40, 20]); setNo(k); setTimeout(() => setNo(-1), 400); return; }
    play(price(k) === left ? "hot" : "pick", 1.25 - price(k) * 0.07); buzz(8 + price(k) * 5);
    burst(["#4be08a", "#fff", "#ffc53d"], price(k) === left ? 2.2 : 0.4 + price(k) * 0.2);
    setTeam([...team, k]);
  };
  return (
    <div className="a-team">
      <h2><b key={left}>${left}</b> left<small>{team.length ? `${team.length} on your team` : "Spend it however you like"}</small></h2>
      <div className="a-shop" style={{ gridTemplateColumns: `auto repeat(${wide}, 1fr)` }}>
        {shop.map((p, k) => [k % wide === 0 && <strong key={`p${k}`}>${price(k)}</strong>,
          <button key={p.src} aria-pressed={team.includes(k)} className={`${team.includes(k) ? "in" : !canPay(k) ? "dear" : ""} ${no === k ? "no" : ""}`} onClick={() => tap(k)}><Photo pic={p} />{team.includes(k) && <i>✓</i>}</button>])}
      </div>
      {team.length > 0
        ? <button className="a-btn" onClick={() => { play("win"); end([...team].sort((a, b) => a - b).map((k) => [shop[k], price(k)]), shop); }}>{left ? "That's my team" : "All spent. That's my team"}</button>
        : <button className="a-btn quiet" disabled={fixed} onClick={() => { play("roll"); setShop(shuffle(pics).slice(0, wide * 5)); setTeam([]); }}>{fixed ? "Same prices for both of you" : "Shuffle the prices"}</button>}
    </div>
  );
}

/** Nobody moves: whoever goes falls off the screen. It's over once half of them are out. */
function Last({ pics, end }: Playing) {
  const goers = Math.floor(pics.length / 2);
  const [out, setOut] = useState<number[]>([]);
  const left = goers - out.length;
  useEffect(() => {
    if (left) return;
    play("hot"); buzz([20, 40, 60]); burst(GOLD, 2, { x: innerWidth / 2, y: innerHeight / 2 });
    const t = setTimeout(() => end([...pics.flatMap((p, k): Row[] => (out.includes(k) ? [] : [[p, 1]])), ...[...out].reverse().map((k): Row => [pics[k], 2])]), 850);
    return () => clearTimeout(t);
  }, [left]);
  return (
    <div className="a-last">
      <h2>{left ? "Who leaves?" : "They stay!"}<small>{left ? (left === 1 ? "One more has to go" : `${left} have to go`) : "The rest is history"}</small></h2>
      <div style={{ gridTemplateColumns: `repeat(${pics.length > 6 ? 3 : 2}, 1fr)` }}>
        {pics.map((p, k) => {
          const gone = out.includes(k);
          return (
            <button key={p.src} disabled={!left} className={gone ? "gone-home" : left ? "" : "stays"} aria-label={gone ? `Bring back ${p.name}` : p.name} onClick={() => {
              if (gone) { play("swoosh"); return setOut(out.filter((x) => x !== k)); }
              play("drop", 0.7 + out.length * 0.08); buzz(20); burst(["#fff", "#9aa0b5"], 0.7);
              setOut([...out, k]);
            }}>
              <strong>{gone ? "Out" : ""}</strong>
              <Photo pic={p} className={k % 2 ? "right" : "left"} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

// --- quick ones ---------------------------------------------------------------------------------

/** One at a time, thrown to the right or to the left. A tap shows more photos of the same one: the next, or on the left the one before. The two marks of the game say what that means: the first one is right. */
const swiper = (game: GameId) => function Swipe({ pics, end }: Playing) {
  const marks = gameOf(game)!.marks!;
  const [said, setSaid] = useState<number[]>([]);
  const [x, setX] = useState(0);
  const [off, setOff] = useState<number | null>(null);
  const [shot, setShot] = useState(0);
  const from = useRef<number | null>(null);
  const n = said.length;
  const say = (v: number) => {
    if (off !== null) return;
    play(v ? "swoosh" : "pick", 0.9 + n * 0.06); buzz(v ? 10 : 22);
    burst([marks[v].color, "#fff"], v ? 0.6 : 1.3, { x: innerWidth * (v ? 0.2 : 0.8), y: innerHeight * 0.45 });
    setOff(v);
    setTimeout(() => {
      const all = [...said, v];
      if (all.length === pics.length) return end(all.map((v, k): Row => [pics[k], v]));
      setSaid(all); setOff(null); setX(0); setShot(0);
    }, 240);
  };
  const shots = [pics[n], ...(pics[n].more ?? [])];
  const flip = (by: number) => {
    if (off !== null || shots.length < 2) return;
    play("tap", 1 + by * 0.1); buzz(8);
    setShot((k) => (k + by + shots.length) % shots.length);
  };
  const lean = off === null ? x : off ? -innerWidth * 1.2 : innerWidth * 1.2;
  const mark = off ?? (x > 40 ? 0 : x < -40 ? 1 : null);
  return (
    <div className="a-swipe">
      <div onPointerDown={(e) => { from.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={(e) => { if (from.current !== null && off === null) setX(e.clientX - from.current); }}
        onPointerUp={(e) => {
          if (from.current === null) return;
          from.current = null;
          if (Math.abs(x) > 80) return say(x > 0 ? 0 : 1);
          if (Math.abs(x) < 8) { const r = e.currentTarget.getBoundingClientRect(); flip(e.clientX < r.x + r.width / 3 ? -1 : 1); }
          setX(0);
        }} onPointerCancel={() => { from.current = null; setX(0); }}>
        {pics.slice(n, n + 2).reverse().map((p) => {
          const top = p === pics[n];
          return <div key={p.src} className="a-throw" style={top ? { transform: `translateX(${lean}px) rotate(${lean / 22}deg)`, transition: from.current === null ? "transform .24s cubic-bezier(.3, .6, .6, 1)" : "none" } : { transform: `scale(${off === null ? 0.94 : 1})` }}>
            {top ? shots.map((s, k) => <span key={s.src} className={k === shot ? "" : "off"}><Photo pic={{ ...s, name: p.name }} /></span>) : <Photo pic={p} />}
            {top && shots.length > 1 && <u aria-hidden="true">{shots.map((s, k) => <span key={s.src} className={k === shot ? "on" : ""} />)}</u>}{top && mark !== null && <i style={{ background: marks[mark].color }} className={mark ? "no" : ""}>{marks[mark].label}</i>}
          </div>;
        })}
        <em>{n + 1} of {pics.length}</em>
      </div>
      <div className="row">{[1, 0].map((v) => <button key={v} className="a-btn" style={{ background: marks[v].color }} onClick={() => say(v)}>{marks[v].label}</button>)}</div>
    </div>
  );
};

/** Four at a time, one tap. With `seconds`, whoever takes too long gets a random one. */
function Four({ pics, end, ask, value, seconds }: { pics: Pic[]; end: End; ask: (round: number) => ReactNode; value: (round: number) => number; seconds?: number }) {
  const [got, setGot] = useState<number[]>([]);
  const [won, setWon] = useState<number | null>(null);
  const [late, setLate] = useState(false);
  const round = got.length;
  const four = pics.slice(round * 4, round * 4 + 4);
  const pick = (k: number, slow = false) => {
    if (won !== null) return;
    play(slow ? "slow" : "pick", 1 + round * 0.1); buzz(slow ? [40, 40, 40] : 22);
    if (!slow) burst(["#fff", "#ffc53d", "#ff3d7f"], 1.4);
    setLate(slow); setWon(k);
  };
  useEffect(() => {
    if (won !== null) {
      const t = setTimeout(() => {
        const all = [...got, round * 4 + won];
        if ((round + 2) * 4 > pics.length) return end(all.map((k, r): Row => [pics[k], value(r)]));
        setGot(all); setWon(null); setLate(false);
      }, 700);
      return () => clearTimeout(t);
    }
    if (!seconds) return;
    const ticks = [1, 2].map((s) => setTimeout(() => play("tick", 1 + s * 0.2), (seconds - s) * 1000));
    const t = setTimeout(() => pick(Math.floor(Math.random() * 4), true), seconds * 1000);
    return () => { clearTimeout(t); ticks.forEach(clearTimeout); };
  }, [won, round]);
  return (
    <div className="a-four">
      <h2 key={`${round}${late}`}>{late ? "Too slow! Luck saved one" : ask(round)}</h2>
      <u>{seconds && <s key={round} style={{ animationDuration: `${seconds}s`, animationPlayState: won === null ? "running" : "paused" }} />}</u>
      <div>{four.map((p, k) => <button key={p.src} className={won === null ? "" : won === k ? "a-kept" : "gone-home"} disabled={won !== null} style={{ animationDelay: won === null ? `${k * 50}ms` : undefined }} onClick={() => pick(k)}><Photo pic={p} className={k % 2 ? "right" : "left"} /></button>)}</div>
    </div>
  );
}
const Save = ({ pics, end }: Playing) => <Four pics={pics} end={end} seconds={3} ask={(r) => (r ? "And now?" : "Save one!")} value={() => 0} />;
function Likely({ pics, end }: Playing) {
  const [start] = useState(() => askFrom(pics));
  const at = (r: number) => (start + r) % ASKS.length;
  return <Four pics={pics} end={end} ask={(r) => <>Who would <b>{ASKS[at(r)][0]}</b>?</>} value={at} />;
}

/** Faces fly by until it's tapped. Then it slows down, and whoever it stops at is the one. */
function Wheel({ pics, end }: Playing) {
  const [won, setWon] = useState<number[]>([]);
  const [at, setAt] = useState(0);
  const [state, setState] = useState<"spin" | "slow" | "stop">("spin");
  const left = pics.map((_, k) => k).filter((k) => !won.includes(k));
  const on = left[at % left.length];
  const role = won.length;
  useEffect(() => {
    if (state !== "spin") return;
    const t = setInterval(() => setAt((x) => x + 1), 75);
    return () => clearInterval(t);
  }, [state]);
  useEffect(() => {
    if (state !== "slow") return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let wait = 0;
    for (const step of [90, 120, 170, 240, 330]) timers.push(setTimeout(() => { play("tick"); setAt((x) => x + 1); }, (wait += step)));
    timers.push(setTimeout(() => setState("stop"), wait + 260));
    return () => timers.forEach(clearTimeout);
  }, [state]);
  useEffect(() => {
    if (state !== "stop") return;
    play("hot"); buzz([20, 30, 60]); burst(GOLD, 2.2, { x: innerWidth / 2, y: innerHeight * 0.4 });
    const t = setTimeout(() => {
      const all = [...won, on];
      if (all.length === WHEEL.length) return end(all.map((k, r): Row => [pics[k], r]));
      setWon(all); setState("spin");
    }, 1000);
    return () => clearTimeout(t);
  }, [state]);
  const marks = gameOf("wheel")!.marks!;
  return (
    <div className="a-wheel">
      <h2 key={role}>Your <b>{WHEEL[role].toLowerCase()}</b> is…</h2>
      <button disabled={state !== "spin"} aria-label="Stop" className={state} onClick={() => { play("tap"); buzz(15); setState("slow"); }}>
        {pics.map((p, k) => <span key={p.src} hidden={k !== on}><Photo pic={p} /></span>)}
        {state === "stop" && <i style={{ background: marks[role].color }}>{WHEEL[role]}</i>}
      </button>
      <div>{WHEEL.map((name, r) => <span key={name}>{won[r] !== undefined ? <><Photo pic={{ ...pics[won[r]], name: "" }} /><i style={{ background: marks[r].color }}>{name}</i></> : <small>{name}</small>}</span>)}</div>
      <p className="a-btn" aria-hidden="true">{state === "spin" ? "Tap to stop" : state === "slow" ? "Wait for it…" : "There you go"}</p>
    </div>
  );
}

export const PLAY: Record<GameId, (p: Playing) => ReactNode> = {
  knockout: Knockout, fmk: Fmk, smash: swiper("smash"), save: Save, likely: Likely, last: Last, wheel: Wheel, rated: swiper("rated"), team: Team, rank: Rank, mini: Mini, king: King,
};

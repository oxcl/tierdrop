import { type CSSProperties, type MouseEvent, type PointerEvent as Touch, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { GOLD, burst, jolt, middle, party } from "@/lib/fx";
import { nameFrom } from "@/lib/names";
import photos from "@/lib/photos.json";
import { buzz, play, wake } from "@/lib/sound";
import type { Rope } from "../worker/tug.ts";
import "./arcade.css";

/** Games on trial. The page isn't linked from anywhere, and nothing played here is saved. */
/** wide: shown whole, with black around it, because cropping it hides what it is.
 * tiny: a blurred preview that comes with the page, for the moment before the photo is there. */
type Shot = { src: string; at?: string; tiny?: string; wide?: boolean };
/** `more` are other photos of the same one, to swipe through. */
type Pic = Shot & { name: string; more?: Shot[] };
type Credited = Shot & { page: string; by: string; licence: string };
const sets = photos as { name: string; pics: (Credited & { name: string; more?: Credited[] })[] }[];
type Game = { id: string; name: string; line: string; min: number; Play: (p: { pics: Pic[]; end: (e: ReactNode) => void }) => ReactNode };

/** Photos that are loaded and unpacked, held on to so the browser keeps them ready to paint. */
const ready = new Map<string, HTMLImageElement>();
function warm(pics: Pic[]) {
  const load = ({ src }: Shot, priority: "auto" | "low") => {
    const old = ready.get(src);
    if (old) return old.decode().catch(() => {});
    const img = new Image();
    img.fetchPriority = priority;
    img.src = src;
    ready.set(src, img);
    return img.decode().catch(() => { ready.delete(src); });
  };
  // Everyone's first photo comes first. The others can wait for that.
  Promise.all(pics.map((p) => load(p, "auto"))).then(() => pics.flatMap((p) => p.more ?? []).forEach((p) => load(p, "low")));
}
/** A phone's own photos are huge and slow to paint, so the games use smaller copies. */
async function shrink(file: File): Promise<Pic> {
  let blob: Blob = file;
  let wide = false;
  try {
    const full = await createImageBitmap(file, { imageOrientation: "from-image" });
    wide = full.width / full.height > 1.1;
    const z = Math.min(1, 1200 / Math.max(full.width, full.height));
    const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(full.width * z), height: Math.round(full.height * z) });
    canvas.getContext("2d")!.drawImage(full, 0, 0, canvas.width, canvas.height);
    full.close();
    // JPEG has no see-through parts, so other kinds of files stay as they are.
    if (z < 1 && file.type === "image/jpeg") blob = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no()), "image/jpeg", 0.85));
  } catch {}
  return { name: nameFrom(file.name), src: URL.createObjectURL(blob), at: wide ? undefined : "50% 25%", wide };
}

/** "Jennie 1" and "Jennie 2" are two photos of Jennie, and so are two called "Jennie". "iPhone 15" and "iPhone 16" are two phones. */
function together(pics: Pic[]): Pic[] {
  const base = (p: Pic) => p.name.replace(/ \d{1,2}$/, "");
  const groups = new Map<string, Pic[]>();
  for (const p of pics) if (p.name) groups.set(base(p), [...(groups.get(base(p)) ?? []), p]);
  const same = (g: Pic[]) => {
    const n = g.map((p) => Number(p.name.slice(base(p).length)) || 1).sort((a, b) => a - b);
    return g.length > 1 && (new Set(g.map((p) => p.name)).size === 1 || n.every((x, k) => x === k + 1));
  };
  return pics.flatMap((p) => {
    const g = groups.get(base(p));
    if (!p.name || !g || !same(g)) return [p];
    const [first, ...more] = [...g].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    return p === g[0] ? [{ ...first, name: base(first), more }] : [];
  });
}

const shuffle = <T,>(list: T[]) => {
  const a = [...list];
  for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; }
  return a;
};
const Photo = ({ pic, className = "", later, children }: { pic: Pic; className?: string; later?: boolean; children?: ReactNode }) => (
  <span className={`ph ${pic.wide ? "wide" : ""} ${className}`} style={pic.tiny ? { backgroundImage: `url(${pic.tiny})`, backgroundPosition: pic.at } : undefined}><img src={pic.src} alt={pic.name} style={{ objectPosition: pic.at }} draggable={false} decoding="sync" fetchPriority={later ? "low" : undefined} loading={later ? "lazy" : undefined} />{pic.name && <b>{pic.name}</b>}{children}</span>
);
const at = new Map<string, number>();
/** One big photo, or several to swipe through. Whichever was on show stays on show the next time around. */
function Photos({ pic, className = "", children }: { pic: Pic; className?: string; children?: ReactNode }) {
  const [k, setK] = useState(() => at.get(pic.src) ?? 0);
  const strip = useRef<HTMLSpanElement>(null);
  const shots: Shot[] = [pic, ...(pic.more ?? [])];
  useLayoutEffect(() => { if (strip.current) strip.current.scrollLeft = k * strip.current.clientWidth; }, []);
  if (shots.length === 1) return <Photo pic={pic} className={className}>{children}</Photo>;
  const flip = (by: number) => (e: MouseEvent) => { e.stopPropagation(); const s = strip.current!; s.scrollTo({ left: (k + by) * s.clientWidth, behavior: "smooth" }); };
  return (
    <span className={`ph shots ${className}`}>
      <span className="reel" ref={strip} onScroll={(e) => {
        const s = e.currentTarget;
        const now = Math.round(s.scrollLeft / s.clientWidth);
        if (now !== k) { at.set(pic.src, now); setK(now); }
      }}>
        {shots.map((x, n) => <Photo key={x.src} pic={{ ...x, name: "" }} later={n !== k} />)}
      </span>
      {pic.name && <b>{pic.name}</b>}
      <span className="dots" aria-hidden="true">{shots.map((x, n) => <span key={x.src} className={n === k ? "on" : ""} />)}</span>
      {k > 0 && <span className="flip" onClick={flip(-1)}>‹</span>}{k < shots.length - 1 && <span className="flip a-next" onClick={flip(1)}>›</span>}
      {children}
    </span>
  );
}
const Winner = ({ pic, title, children }: { pic: Pic; title: string; children?: ReactNode }) => (
  <div className="a-win"><Photos pic={{ ...pic, name: "" }} /><div><small>{title}</small><h1>{pic.name}</h1>{children}</div></div>
);
const Strip = ({ rows }: { rows: { label: ReactNode; pic: Pic; color?: string }[] }) => (
  <ul className="a-strip">{rows.map((r, k) => <li key={k}><Photo pic={r.pic} /><i style={{ background: r.color }}>{r.label}</i></li>)}</ul>
);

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

function Knockout({ pics, end }: { pics: Pic[]; end: (e: ReactNode) => void }) {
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
  const crown = (k: number) => (k === king ? <i key="c" className={`a-crown ${streak > 2 ? "hot" : ""}`}>{streak > 2 ? "🔥" : "👑"} {streak} in a row</i> : null);
  return <Versus stays heat={(n - 2) / Math.max(1, pics.length - 2)} pair={pair} badge={[crown(0), crown(1)]} note={king < 0 ? "Who starts on the throne?" : `${pics.length - n + 1} left to face`} onPick={(w) => {
    const held = w === king;
    const now = held ? streak + 1 : 1;
    const past = held || king < 0 ? reigns : [...reigns, { pic: pair[king], n: streak }];
    // Holding on for long gets a cheer, and so does ending it.
    if ((!held && streak > 2) || (held && now % 5 === 0) || now === 3) { play("hot"); burst(["#ff9a3d", "#ffc53d", "#ff3d3d"], 2.4, { x: innerWidth / 2, y: innerHeight / 2 }); }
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
function Rank({ pics, end }: { pics: Pic[]; end: (e: ReactNode) => void }) {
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
      <div className="a-places">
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
      <button className="a-btn" disabled={!done} onClick={() => { play("win"); const o = put as number[]; end(<Winner pic={ten[o[0]]} title="Your number one"><Strip rows={o.slice(1).map((p, k) => ({ pic: ten[p], label: k + 2 }))} /></Winner>); }}>{done ? "Lock it in" : `${ten.length - hand.length} of ${ten.length}`}</button>
      {ghost && <div className="a-ghost" style={{ left: ghost.x, top: ghost.y }}><Photo pic={ten[ghost.pic]} /></div>}
    </div>
  );
}

const TIERS = [["S", "#ff5a5f"], ["A", "#ff9a3d"], ["B", "#ffc53d"], ["C", "#2bcb92"], ["D", "#4a9bff"]];
const TRAY = TIERS.length;
/** A real tier list, only short. Any number of people fit in a tier. */
function Mini({ pics, end }: { pics: Pic[]; end: (e: ReactNode) => void }) {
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
      <div className="a-tray" data-slot={TRAY}>
        {hand.length ? some.map((_, k) => (hand.includes(k) ? card(k) : <span key={k} />))
          : <button className="a-btn" onClick={() => { play("win"); end(<div className="a-sum"><h1>Fight me</h1><div className="a-tiers">{TIERS.map(([name, color], t) => <div key={name}><b className="a-tier" style={{ background: color }}>{name}</b>{put[t].map((k) => <span key={k} className="a-card"><Photo pic={some[k]} /></span>)}</div>)}</div></div>); }}>Lock it in</button>}
      </div>
      {ghost && <div className="a-ghost" style={{ left: ghost.x, top: ghost.y }}><Photo pic={some[ghost.pic]} /></div>}
    </div>
  );
}

const FATE = [{ label: "Fuck", color: "#ff3d7f" }, { label: "Marry", color: "#ffc53d" }, { label: "Kill", color: "#5b6078" }];
/** Asks for one at a time. The last one standing has no say in it. */
function Fmk({ pics, end }: { pics: Pic[]; end: (e: ReactNode) => void }) {
  const rounds = Math.min(5, Math.floor(pics.length / 3));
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
        end(<div className="a-sum"><h1>No regrets?</h1>{next.map((w, r) => <Strip key={r} rows={FATE.map((x, f) => ({ pic: pics[r * 3 + w[f]], ...x }))} />)}</div>);
      }}>{done ? (all.length + 1 < rounds ? "Next three" : "See them all") : `${all.length + 1} of ${rounds}`}</button>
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
        ? <button className="a-btn" onClick={() => { play("win"); const t = [...team].sort((a, b) => a - b); end(<div className="a-sum"><h1>My $15 team</h1><Strip rows={t.map((k) => ({ pic: shop[k], label: `$${price(k)}`, color: "#1f9d55" }))} />{left > 0 && <p>${left} left over. Interesting.</p>}</div>); }}>{left ? "That's my team" : "All spent. That's my team"}</button>
        : <button className="a-btn quiet" onClick={() => { play("roll"); setShop(shuffle(pics).slice(0, wide * 5)); setTeam([]); }}>Shuffle the prices</button>}
    </div>
  );
}

/** Nobody moves: whoever goes falls off the screen and leaves their number behind. */
function Last({ pics, end }: { pics: Pic[]; end: (e: ReactNode) => void }) {
  const nine = pics.slice(0, 9);
  const [out, setOut] = useState<number[]>([]);
  const [zoom, setZoom] = useState<{ pic: Pic; from: DOMRect } | null>(null);
  const cells = useRef<(HTMLButtonElement | null)[]>([]);
  const left = nine.length - out.length;
  const over = left === 1;
  const last = nine.findIndex((_, k) => !out.includes(k));
  useEffect(() => {
    if (!over) return;
    // The last one falls first, then the survivor grows from where they stood.
    const a = setTimeout(() => { play("win"); buzz([20, 40, 60]); burst(GOLD, 2.4, middle(cells.current[last]!)); setZoom({ pic: nine[last], from: cells.current[last]!.getBoundingClientRect() }); }, 480);
    const b = setTimeout(() => end(<Winner pic={nine[last]} title="Last one standing"><Strip rows={[...out].reverse().map((x, n) => ({ pic: nine[x], label: n + 2 }))} /></Winner>), 1080);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [over]);
  return (
    <div className="a-last">
      <h2>{over ? "And then there was one" : left === 2 ? "One has to go" : "Who leaves?"}<small>{out.length ? "Tap a number to bring them back" : "Tap someone to send them home"}</small></h2>
      <div>
        {nine.map((p, k) => {
          const gone = out.indexOf(k);
          return (
            <button key={p.src} ref={(el) => { cells.current[k] = el; }} disabled={over} className={gone < 0 ? "" : "gone-home"} aria-label={gone < 0 ? p.name : `Bring back ${p.name}`} onClick={() => {
              if (gone >= 0) { play("swoosh"); return setOut(out.filter((x) => x !== k)); }
              play("drop", 0.7 + out.length * 0.05); buzz(20); burst(["#fff", "#9aa0b5"], 0.7);
              setOut([...out, k]);
            }}>
              <strong>{gone < 0 ? "" : nine.length - gone}</strong>
              <Photo pic={p} className={k % 2 ? "right" : "left"} />
            </button>
          );
        })}
      </div>
      {zoom && <div className="a-zoom" style={{ "--x": `${zoom.from.left}px`, "--y": `${zoom.from.top}px`, "--w": `${zoom.from.width}px`, "--h": `${zoom.from.height}px` } as CSSProperties}><Photo pic={{ ...zoom.pic, name: "" }} /></div>}
    </div>
  );
}

const SMALL = "BCDFGHJKLMNPQRSTVWXZ";
/** Two sides, any number of phones. Yours is always the bottom half. Who's winning is decided in worker/tug.ts. */
function Tug({ set, leave }: { set: number; leave: () => void }) {
  const [code] = useState(() => new URLSearchParams(location.search).get("tug")?.match(/^[A-Z]{5}$/)?.[0] ?? Array.from(crypto.getRandomValues(new Uint8Array(5)), (x) => SMALL[x % SMALL.length]).join(""));
  const [rope, setRope] = useState<Rope | null>(null);
  const [line, setLine] = useState<"open" | "lost" | "idle">("open");
  const [, redraw] = useState(0);
  const [copied, setCopied] = useState(false);
  const ws = useRef<WebSocket | null>(null);
  const taps = useRef({ made: 0, sent: 0 });
  const url = () => `${location.origin}/games?tug=${code}`;
  const topic = useRef(set);
  useEffect(() => {
    // In the address, so a reload or a copied link leads back here.
    history.replaceState(history.state, "", `/games?tug=${code}`);
    return () => history.replaceState(history.state, "", "/games");
  }, []);
  useEffect(() => {
    if (line === "idle") return;
    let again: ReturnType<typeof setTimeout>;
    let over = false;
    const connect = () => {
      const s = new WebSocket(`${location.origin.replace("http", "ws")}/tug/${code}?set=${topic.current}`);
      ws.current = s;
      taps.current = { made: 0, sent: 0 };
      s.onmessage = (e) => { const r = JSON.parse(e.data) as Rope; topic.current = r.set; setRope(r); setLine("open"); };
      s.onclose = (e) => { if (over) return; if (e.code === 4000) return setLine("idle"); setLine("lost"); again = setTimeout(connect, 1200); };
    };
    connect();
    const beat = setInterval(() => {
      const t = taps.current;
      if (t.made > t.sent && ws.current?.readyState === 1) { ws.current.send(JSON.stringify({ tap: t.made - t.sent })); t.sent = t.made; }
    }, 50);
    return () => { over = true; clearTimeout(again); clearInterval(beat); ws.current?.close(); };
  }, [line === "idle"]);
  const phase = rope?.phase;
  useEffect(() => { if (rope) warm(sets[rope.set].pics); }, [rope?.set]);
  useEffect(() => { if (phase === "count") play("tick"); }, [phase, rope?.count]);
  useEffect(() => {
    if (!rope) return;
    const mine = rope.score[rope.you] > rope.score[1 - rope.you];
    if (phase === "won") { play(rope.pull > 0 === (rope.you === 0) ? "hot" : "drop"); buzz([30, 40, 60]); if (rope.pull > 0 === (rope.you === 0)) burst(GOLD, 3, { x: innerWidth / 2, y: innerHeight / 2 }); }
    if (phase === "over" && mine) { play("win"); party(); }
  }, [phase]);

  if (line === "idle") return <div className="a-sum"><h1>Still there?</h1><p>The rope got tired of waiting.</p><button className="a-btn" onClick={() => setLine("open")}>Grab it again</button></div>;
  if (!rope) return <div className="a-sum"><h1>{line === "lost" ? "No connection" : "Getting the rope…"}</h1></div>;
  const go = () => { wake(); play("swoosh"); ws.current?.send(JSON.stringify({ go: 1 })); };
  const here = rope.crowd[0] + rope.crowd[1];
  const pics = sets[rope.set].pics;
  const [us, them] = [rope.you, 1 - rope.you];
  if (phase === "lobby") return (
    <div className="a-sum a-rope">
      <h1>Tug of war</h1>
      <p>Everyone on their own phone. Scan this or open the link.</p>
      <img src={`/tug/${code}/qr`} alt="QR code that opens this game" width={210} height={210} />
      <button className="a-btn quiet" onClick={() => {
        if (navigator.share) return void navigator.share({ title: "Tug of war", text: "Grab the rope!", url: url() }).catch(() => {});
        navigator.clipboard.writeText(url()).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); }, () => prompt("Copy this link", url()));
      }}>{copied ? "Link copied" : "Send the link"}</button>
      <button className="a-btn" disabled={here < 2} onClick={go}>{here < 2 ? "Waiting for someone…" : here === 2 ? "Start, 1 on 1" : `Start, ${Math.max(...rope.crowd)} on ${Math.min(...rope.crowd)}`}</button>
    </div>
  );
  if (phase === "over") {
    const won = rope.score[us] > rope.score[them];
    return <><Winner pic={pics[rope.pair[rope.pull > 0 ? 0 : 1]]} title={`${won ? "You won" : "You lost"} ${rope.score[us]}–${rope.score[them]}`} /><footer><button className="a-btn" onClick={go}>Rematch</button><button className="a-btn quiet" onClick={leave}>Another game</button></footer></>;
  }
  // Taps that are still on their way already show on this phone.
  const extra = phase === "pull" ? (taps.current.made - rope.seen) * rope.step : 0;
  const ours = Math.max(-100, Math.min(100, rope.pull * (us ? -1 : 1) + extra));
  const wonIt = rope.pull > 0 === (us === 0);
  return (
    <div className={`a-tug ${phase}`} style={{ gridTemplateRows: `${50 - ours * 0.42}fr ${50 + ours * 0.42}fr` }} onPointerDown={(e) => {
      if (phase !== "pull") return;
      wake(); play("tap", 0.9 + ours / 250); taps.current.made++; burst(["#fff", "#ffc53d"], 0.35); redraw((x) => x + 1);
      e.currentTarget.lastElementChild!.animate([{ transform: "scale(1.025)" }, { transform: "none" }], 120);
    }}>
      {[them, us].map((side, k) => (
        <div key={side}>
          <Photo pic={pics[rope.pair[side]]} />
          <em>{line === "lost" ? (k ? "Reconnecting…" : "") : phase === "won" ? (wonIt === !!k ? "Won!" : "") : k === 0 ? `Them · ${rope.score[them]}` : phase === "pull" ? "TAP TAP TAP" : `You · ${rope.score[us]}`}</em>
        </div>
      ))}
      {phase === "count" && <strong key={rope.count}>{rope.count}</strong>}
    </div>
  );
}

const GAMES: Game[] = [
  { id: "knockout", name: "Knockout", line: "Two in, one stays. Down to a winner.", min: 4, Play: Knockout },
  { id: "fmk", name: "Fuck, Marry, Kill", line: "Three at a time. No skipping.", min: 3, Play: Fmk },
  { id: "team", name: "$15 team", line: "Fifteen dollars. Three stars, or a crowd?", min: 10, Play: Team },
  { id: "last", name: "Last one standing", line: "Nine in the room. Send one home at a time.", min: 9, Play: Last },
  { id: "rank", name: "Rank them", line: "One by one. Move them as often as you like.", min: 6, Play: Rank },
  { id: "mini", name: "Mini tier list", line: "S to D, the classic. Only quicker.", min: 5, Play: Mini },
  { id: "king", name: "King of the hill", line: "The winner stays. How long can they last?", min: 4, Play: King },
];

export function Arcade() {
  const [set, setSet] = useState(0);
  const [mine, setMine] = useState<Pic[]>([]);
  const [game, setGame] = useState<Game | null>(null);
  const [run, setRun] = useState<{ key: number; pics: Pic[] }>({ key: 0, pics: [] });
  const [result, setResult] = useState<ReactNode>(null);
  const [busy, setBusy] = useState(false);
  const pics: Pic[] = set < 0 ? mine : (sets[set]?.pics ?? []);
  // Starts loading as soon as a set is on screen, well before the first game.
  useEffect(() => warm(pics), [set, mine]);
  const finish = (e: ReactNode) => { setResult(e); party(); buzz([30, 50, 30, 50, 90]); };
  const start = (g: Game) => {
    wake();
    play("swoosh"); setResult(null); setRun({ key: run.key + 1, pics: shuffle(pics) }); setGame(g); scrollTo(0, 0);
  };
  // Someone's invitation leads straight into the game.
  const [tug, setTug] = useState(false);
  useEffect(() => { if (new URLSearchParams(location.search).has("tug")) setTug(true); }, []);
  if (tug) return (
    <main className="arc">
      <header><button aria-label="Leave" onClick={() => setTug(false)}>✕</button><b>Tug of war</b></header>
      <Tug set={Math.max(0, set)} leave={() => setTug(false)} />
    </main>
  );
  if (game) return (
    <main className="arc" key={run.key}>
      <header><button aria-label="Leave" onClick={() => setGame(null)}>✕</button><b>{game.name}</b></header>
      {result ?? <game.Play pics={run.pics} end={finish} />}
      {result && <footer><button className="a-btn" onClick={() => start(game)}>Again</button><button className="a-btn quiet" onClick={() => setGame(null)}>Another game</button></footer>}
    </main>
  );
  return (
    <main className="arc-menu">
      <h1>Pick your people. Pick a game.</h1>
      <div className="a-sets">
        {sets.map((s, k) => <button key={s.name} aria-pressed={set === k} onClick={() => setSet(k)}><Photo pic={{ ...s.pics[0], name: s.name }} /></button>)}
        <label className={set < 0 ? "on" : ""}><input type="file" accept="image/*" multiple onChange={async (e) => {
          const files = [...(e.target.files ?? [])];
          if (!files.length) return;
          setBusy(true);
          mine.flatMap((p) => [p, ...(p.more ?? [])]).forEach((p) => { ready.delete(p.src); URL.revokeObjectURL(p.src); });
          const next: Pic[] = [];
          // A few at a time, so a big selection doesn't fill up the phone's memory.
          for (let k = 0; k < files.length; k += 4) next.push(...await Promise.all(files.slice(k, k + 4).map(shrink)));
          setMine(together(next)); setSet(-1); setBusy(false);
        }} /><strong>{busy ? "One moment…" : mine.length ? `My ${mine.length} photos` : "+ My photos"}</strong><small>They stay on this phone</small></label>
      </div>
      <div className="a-games">
        {GAMES.map((g, k) => { const short = pics.length < g.min; return <button key={g.id} disabled={short} onClick={() => start(g)}>{pics.length > 0 && <Photo pic={{ ...pics[(k * 2 + 1) % pics.length], name: "" }} />}<span><b>{g.name}</b><small>{short ? `Needs ${g.min} photos` : g.line}</small></span></button>; })}
        {set >= 0 && <button onClick={() => { wake(); play("swoosh"); setTug(true); scrollTo(0, 0); }}><Photo pic={{ ...pics[15], name: "" }} /><i>Live</i><span><b>Tug of war</b><small>Every phone's a pair of hands. Tap like mad.</small></span></button>}
      </div>
      {set >= 0 && <details><summary>Photo credits</summary><ul>{sets.flatMap((s) => s.pics).flatMap((p) => [p, ...(p.more ?? [])].map((x) => ({ ...x, name: p.name }))).map((p) => <li key={p.src}><a href={p.page} rel="noreferrer">{p.name}</a>: {p.by}, {p.licence}</li>)}</ul></details>}
    </main>
  );
}

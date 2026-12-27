import { useEffect, useRef, useState } from "react";
import type { Rope } from "../worker/tug.ts";
import { api } from "@/lib/api";
import { GOLD, burst, party } from "@/lib/fx";
import { buzz, play, wake } from "@/lib/sound";
import { type PhotoSet, ourSet } from "@/lib/types";
import { Winner } from "./Ending";
import { Photo, warm } from "./photo";

const SMALL = "BCDFGHJKLMNPQRSTVWXZ";
/** Two sides, any number of phones. Yours is always the bottom half. Who's winning is decided in worker/tug.ts. */
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (x) => SMALL[x % SMALL.length]).join("");
export function Tug({ code, set: first, leave }: { code: string; /** What to pull about, for whoever starts it. */ set: string | null; leave: () => void }) {
  const [set, setSet] = useState<PhotoSet | null>(null);
  const [rope, setRope] = useState<Rope | null>(null);
  const [line, setLine] = useState<"open" | "lost" | "idle">("open");
  const [, redraw] = useState(0);
  const [copied, setCopied] = useState(false);
  const ws = useRef<WebSocket | null>(null);
  const taps = useRef({ made: 0, sent: 0 });
  const url = () => `${location.origin}/t/${code}`;
  const topic = useRef(first ?? "");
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
  useEffect(() => {
    if (!rope) return;
    if (set?.id === rope.set) return warm(set.pics);
    const ours = ourSet(rope.set);
    if (ours) return setSet(ours);
    // Tries again when the connection does.
    api<PhotoSet>(`/sets/${rope.set}`).then(setSet, () => {});
  }, [rope?.set, set, line]);
  useEffect(() => { if (phase === "count") play("tick"); }, [phase, rope?.count]);
  useEffect(() => {
    if (!rope) return;
    const mine = rope.score[rope.you] > rope.score[1 - rope.you];
    if (phase === "won") { play(rope.pull > 0 === (rope.you === 0) ? "hot" : "drop"); buzz([30, 40, 60]); if (rope.pull > 0 === (rope.you === 0)) burst(GOLD, 3, { x: innerWidth / 2, y: innerHeight / 2 }); }
    if (phase === "over" && mine) { play("win"); party(); }
  }, [phase]);

  if (line === "idle") return <div className="a-sum"><h1>Still there?</h1><p>The rope got tired of waiting.</p><button className="a-btn" onClick={() => setLine("open")}>Grab it again</button></div>;
  if (!rope || set?.id !== rope.set) return <div className="a-sum"><h1>{line === "lost" ? "No connection" : "Getting the rope…"}</h1></div>;
  const go = () => { wake(); play("swoosh"); ws.current?.send(JSON.stringify({ go: 1 })); };
  const here = rope.crowd[0] + rope.crowd[1];
  const pics = set.pics;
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

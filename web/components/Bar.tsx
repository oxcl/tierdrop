import { useEffect, useState } from "react";
import { Link } from "@/lib/router";
import { muted, play, setMuted, wake } from "@/lib/sound";

const SPOTS = ["", "right", "left"];
const kept = () => { try { return localStorage.getItem("cam") ?? ""; } catch { return ""; } };

/** What's over every game: the way out, room for a camera, what's being played, and whose it is. */
export function Bar({ title, leave }: { title?: string; /** Without it, out is the front page. */ leave?: () => void }) {
  /** Which side is kept free for somebody's camera. Phones held upright only have one place for it, the bottom. */
  const [cam, setCam] = useState("");
  const [moved, setMoved] = useState(0);
  const [quiet, setQuiet] = useState(false);
  useEffect(() => { setCam(kept()); setQuiet(muted()); }, []);
  const hush = () => { setMuted(!quiet); setQuiet(!quiet); if (quiet) { wake(); play("tap"); } };
  useEffect(() => { document.documentElement.dataset.cam = cam; return () => { delete document.documentElement.dataset.cam; }; }, [cam]);
  const move = () => {
    const spots = matchMedia("(orientation: portrait)").matches ? SPOTS.slice(0, 2) : SPOTS;
    const next = cam && spots.length === 2 ? "" : spots[(spots.indexOf(cam) + 1) % spots.length];
    setCam(next); setMoved(moved + 1);
    try { localStorage.setItem("cam", next); } catch {}
  };
  return <>
    <header>
      <span>
        {leave ? <button aria-label="Leave" onClick={leave}>✕</button> : <Link href="/" aria-label="Home">✕</Link>}
        <button aria-label="Mute" title={quiet ? "Sound is off" : "Sound is on"} aria-pressed={quiet} onClick={hush}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 19V5L7.5 9.5Z" fill="currentColor" />{quiet ? <path d="m16 9.5 5 5m0-5-5 5" /> : <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" />}</svg></button>
        <button className="cam" title="Leaves room for your camera" aria-pressed={!!cam} onClick={move}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" aria-hidden="true"><rect x="2.5" y="6" width="13" height="12" rx="3" /><path d="m15.5 11 6-3.5v9l-6-3.5" /></svg><small>Streamer mode</small></button>
      </span>
      <b>{title}</b>
      {/* Opens on its own, so a slip of the finger doesn't end a game. */}
      <a className="logo" href="/" target="_blank" rel="noopener"><img src="/icon.svg" alt="" />ZuzuPick</a>
    </header>
    {cam && moved > 0 && <div key={moved} className="cam-here">Streamer mode: you go here</div>}
  </>;
}

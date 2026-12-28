import { useEffect, useState } from "react";
import { Link } from "@/lib/router";

const SPOTS = ["", "right", "left"];
const kept = () => { try { return localStorage.getItem("cam") ?? ""; } catch { return ""; } };

/** What's over every game: the way out, room for a camera, what's being played, and whose it is. */
export function Bar({ title, leave }: { title?: string; /** Without it, out is the front page. */ leave?: () => void }) {
  /** Which side is kept free for somebody's camera. Phones held upright only have one place for it, the bottom. */
  const [cam, setCam] = useState("");
  const [moved, setMoved] = useState(0);
  useEffect(() => setCam(kept()), []);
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
        <button className="cam" aria-label="Room for your camera" title="Room for your camera" aria-pressed={!!cam} onClick={move}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" aria-hidden="true"><rect x="2.5" y="6" width="13" height="12" rx="3" /><path d="m15.5 11 6-3.5v9l-6-3.5" /></svg></button>
      </span>
      <b>{title}</b>
      {/* Opens on its own, so a slip of the finger doesn't end a game. */}
      <a className="logo" href="/" target="_blank" rel="noopener"><img src="/icon.svg" alt="" />ZuzuPick</a>
    </header>
    {cam && moved > 0 && <div key={moved} className="cam-here">You go here</div>}
  </>;
}

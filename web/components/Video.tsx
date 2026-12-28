import { useEffect, useRef, useState } from "react";
import { type Film, H, type Images, type Options, STYLES, type StyleId, W, film } from "@/lib/film";
import { local } from "@/lib/own";
import type { View } from "@/lib/page";
import { Link, useRouter } from "@/lib/router";
import { load, toFile } from "@/lib/render";
import type { PhotoSet } from "@/lib/types";
import { Glow } from "./photo";

export function VideoPage({ set: given }: Extract<View, { kind: "video" }>) {
  const router = useRouter();
  const [set, setSet] = useState(given);
  useEffect(() => { if (!set) { if (local.set) setSet(local.set); else router.replace("/create"); } }, []);
  return set ? <Maker set={set} /> : <main className="page" />;
}

/** Turns a set into something to post: pick a style, watch it, save it. */
function Maker({ set }: { set: PhotoSet }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [images, setImages] = useState<Images | null>(null);
  const [style, setStyle] = useState<StyleId>("save");
  const [now, setNow] = useState<Film | null>(null);
  const [options, setOptions] = useState<Options>({ moves: false, frame: false, room: false });
  /** How far along the file is, from 0 to 1. */
  const [part, setPart] = useState<number | null>(null);
  const [file, setFile] = useState<{ file: File; url: string } | null>(null);
  const [note, setNote] = useState("");
  const gone = useRef(false);

  useEffect(() => { gone.current = false; void load(set.pics).then(setImages); return () => { gone.current = true; }; }, []);
  const fresh = (id: StyleId, how = options) => { setStyle(id); setOptions(how); setFile(null); setNote(""); if (images) setNow(film(set, id, images, how)); };
  useEffect(() => { if (images) fresh(style); }, [images]);
  useEffect(() => () => { if (file) URL.revokeObjectURL(file.url); }, [file]);

  const busy = part !== null;
  // Plays it over and over.
  useEffect(() => {
    if (!now || busy) return;
    const g = canvas.current!.getContext("2d")!;
    const from = performance.now();
    let frame = 0;
    const step = () => { now.draw(g, ((performance.now() - from) / 1000) % now.long); if (options.moves || options.frame) frame = requestAnimationFrame(step); };
    step();
    return () => cancelAnimationFrame(frame);
  }, [now, busy]);

  const picture = () => {
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    now!.draw(c.getContext("2d")!, 0);
    c.toBlob((b) => {
      if (!b) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b); a.download = `zuzupick-${set.id}-${style}.jpg`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    }, "image/jpeg", 0.93);
  };
  const make = async () => {
    setPart(0); setNote("");
    const blob = await toFile(now!, canvas.current!, setPart, () => gone.current).catch((e) => { console.warn(e); return null; });
    if (gone.current) return;
    setPart(null);
    if (!blob) return setNote("This browser can't make videos. Chrome on a computer or a newer phone can.");
    const made = new File([blob], `zuzupick-${set.id}-${style}.mp4`, { type: "video/mp4" });
    setFile({ file: made, url: URL.createObjectURL(made) });
  };
  const can = file && typeof navigator !== "undefined" && !!navigator.canShare?.({ files: [file.file] });
  return (
    <main className="page v-page">
      <Glow pics={set.pics.slice(0, 3)} />
      <canvas ref={canvas} width={W} height={H} role="img" aria-label={`A video of ${set.title}`} />
      <div className="v-side">
        <h1>Make a video</h1>
        <div className="v-styles">{STYLES.filter((s) => s.min <= set.pics.length && (s.id !== "smash" || set.mix.includes("smash"))).map((s) => <button key={s.id} aria-pressed={s.id === style} disabled={busy} onClick={() => fresh(s.id)}>{s.name}</button>)}</div>
        <div className="row">
          <button className="a-btn quiet" disabled={busy || !now} onClick={() => fresh(style)}>Shuffle</button>
          {options.moves || options.frame ? null : <button className="a-btn quiet" disabled={!now} onClick={picture}>Save picture</button>}
        </div>
        <div className="v-more">
          <label><input type="checkbox" checked={options.room} disabled={busy} onChange={() => fresh(style, { ...options, room: !options.room })} />Room for a face</label>
          <label><input type="checkbox" checked={options.moves} disabled={busy} onChange={() => fresh(style, { ...options, moves: !options.moves })} />Rounds with a countdown</label>
          <label><input type="checkbox" checked={options.frame} disabled={busy} onChange={() => fresh(style, { ...options, frame: !options.frame })} />Intro and outro</label>
        </div>
        {file ? <div className="row">
          {can && <button className="a-btn" onClick={() => void navigator.share({ files: [file.file], text: now!.caption }).catch(() => {})}>Post it</button>}
          <a className={`a-btn ${can ? "quiet" : ""}`} href={file.url} download={file.file.name}>Download</a>
        </div> : <button className="a-btn" disabled={busy || !now} onClick={() => void make()}>{busy ? `${Math.round(part * 100)}%` : "Make the video"}</button>}
        <div className="row">
          <button className="a-btn quiet" disabled={!now} onClick={() => void navigator.clipboard.writeText(now!.caption).then(() => setNote("Caption copied"), () => prompt("Copy this", now!.caption))}>Copy a caption</button>
          <Link className="a-btn quiet" href={`/set/${set.id}`}>Back</Link>
        </div>
        <p className="hint" role="status">{note || (busy ? "Keep this page open." : "It has no sound, so you can add a trending one when you post it.")}</p>
      </div>
    </main>
  );
}

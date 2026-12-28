import { useEffect, useRef, useState } from "react";
import { type Film, H, type Images, STYLES, type StyleId, W, film } from "@/lib/film";
import { local } from "@/lib/own";
import type { View } from "@/lib/page";
import { Link, useRouter, useSite } from "@/lib/router";
import { load, mixdown, toFile } from "@/lib/render";
import { muted } from "@/lib/sound";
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
  const { host } = useSite();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [images, setImages] = useState<Images | null>(null);
  const [style, setStyle] = useState<StyleId>("versus");
  const [now, setNow] = useState<Film | null>(null);
  const [sound, setSound] = useState(false);
  /** How far along the file is, from 0 to 1. */
  const [part, setPart] = useState<number | null>(null);
  const [file, setFile] = useState<{ file: File; url: string } | null>(null);
  const [note, setNote] = useState("");
  const gone = useRef(false);

  useEffect(() => { gone.current = false; void load(set.pics).then(setImages); setSound(!muted()); return () => { gone.current = true; }; }, []);
  const fresh = (id: StyleId) => { setStyle(id); setFile(null); setNote(""); if (images) setNow(film(set, id, images, host)); };
  useEffect(() => { if (images) fresh(style); }, [images]);
  useEffect(() => () => { if (file) URL.revokeObjectURL(file.url); }, [file]);

  const busy = part !== null;
  // Plays it over and over, with its sound.
  useEffect(() => {
    if (!now || busy) return;
    const g = canvas.current!.getContext("2d")!;
    let [frame, over, from] = [0, false, performance.now()];
    let ctx: AudioContext | undefined;
    if (sound) void mixdown(now).then((buffer) => {
      if (over) return;
      ctx = new AudioContext();
      const src = ctx.createBufferSource();
      src.buffer = buffer; src.loop = true; src.connect(ctx.destination);
      from = performance.now(); src.start();
    }).catch(() => {});
    const step = () => { now.draw(g, ((performance.now() - from) / 1000) % now.long); frame = requestAnimationFrame(step); };
    step();
    return () => { over = true; cancelAnimationFrame(frame); void ctx?.close(); };
  }, [now, busy, sound]);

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
          <button className="a-btn quiet" disabled={busy} onClick={() => setSound(!sound)}>{sound ? "Sound off" : "Sound on"}</button>
        </div>
        {file ? <div className="row">
          {can && <button className="a-btn" onClick={() => void navigator.share({ files: [file.file], text: now!.caption }).catch(() => {})}>Post it</button>}
          <a className={`a-btn ${can ? "quiet" : ""}`} href={file.url} download={file.file.name}>Download</a>
        </div> : <button className="a-btn" disabled={busy || !now} onClick={() => void make()}>{busy ? `${Math.round(part * 100)}%` : "Make the video"}</button>}
        <div className="row">
          <button className="a-btn quiet" disabled={!now} onClick={() => void navigator.clipboard.writeText(now!.caption).then(() => setNote("Caption copied"), () => prompt("Copy this", now!.caption))}>Copy a caption</button>
          <Link className="a-btn quiet" href={`/set/${set.id}`}>Back</Link>
        </div>
        <p className="hint" role="status">{note || (busy ? "Keep this page open." : "")}</p>
      </div>
    </main>
  );
}

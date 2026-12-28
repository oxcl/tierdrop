import { type CSSProperties, type MouseEvent, type ReactNode, useLayoutEffect, useRef, useState } from "react";
import type { Pic, Shot } from "@/lib/types";

/** Photos that are loaded and unpacked, held on to so the browser keeps them ready to paint. */
export const ready = new Map<string, HTMLImageElement>();
export function warm(pics: Pic[]) {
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

export const Photo = ({ pic, className = "", later, children }: { pic: Pic; className?: string; later?: boolean; children?: ReactNode }) => (
  <span className={`ph ${pic.wide ? "wide" : ""} ${pic.safe ? "safe" : ""} ${className}`} style={{ backgroundImage: pic.tiny ? `url(${pic.tiny})` : pic.safe && !pic.wide ? `url(${pic.src})` : undefined, backgroundPosition: pic.at, "--fit": pic.fit } as CSSProperties}><img src={pic.src} alt={pic.name} style={{ objectPosition: pic.at }} draggable={false} decoding="sync" fetchPriority={later ? "low" : undefined} loading={later ? "lazy" : undefined} />{pic.name && <b>{pic.name}</b>}{children}</span>
);
/** Colour from a few photos, far out of focus. It fills the room around everything on big screens, where it would be black. */
export const Glow = ({ pics }: { pics: Pic[] }) => <div className="glow" aria-hidden="true"><div>{pics.map((p, k) => <span key={k} style={{ backgroundImage: `url(${p.tiny ?? p.src})` }} />)}</div></div>;

const at = new Map<string, number>();
/** One big photo, or several to swipe through. Whichever was on show stays on show the next time around. */
export function Photos({ pic, className = "", children }: { pic: Pic; className?: string; children?: ReactNode }) {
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

import { artOf } from "@/lib/art";
import { Link } from "@/lib/router";
import { useState, type CSSProperties, type ReactNode } from "react";
import { posterVars, tileColor } from "@/lib/site";
import type { Item, ListCard } from "@/lib/types";

export type Mood = "happy" | "wow" | "smug" | "cry";

/** Drip, the mascot: a tear drop with opinions. `look` moves the eyes, -1 (left) to 1 (right). */
export function Drip({ mood = "happy", size = 120, crown = false, look = 0 }: { mood?: Mood; size?: number; crown?: boolean; look?: number }) {
  return (
    <svg viewBox="0 0 120 134" width={size} height={(size * 134) / 120} className="drip" aria-hidden="true">
      <path d="M60 10C74 36 104 55 104 84a44 40 0 0 1-88 0C16 55 46 36 60 10Z" fill="#fff" stroke="#fff" strokeWidth="11" strokeLinejoin="round" />
      <path d="M60 14C74 40 104 60 104 88a44 38 0 0 1-88 0C16 60 46 40 60 14Z" fill="#1b66cc" />
      <path d="M60 10C74 36 104 55 104 82a44 38 0 0 1-88 0C16 55 46 36 60 10Z" fill="#4a9bff" />
      <path d="M31 72c2-13 9-21 16-29" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none" opacity=".6" />
      {mood === "smug" ? (
        <>
          <path d="M34 80h20M66 80h20" stroke="#20253a" strokeWidth="5" strokeLinecap="round" />
          <path d="M38 81a6 7 0 0 0 13 0M70 81a6 7 0 0 0 13 0" fill="#20253a" />
        </>
      ) : (
        <>
          <ellipse cx="45" cy="80" rx="10.5" ry={mood === "wow" ? 13.5 : 11.5} fill="#fff" />
          <ellipse cx="75" cy="80" rx="10.5" ry={mood === "wow" ? 13.5 : 11.5} fill="#fff" />
          <g style={{ transform: `translateX(${look * 5}px)`, transition: "transform .15s" }}><circle cx="46" cy="81" r="5.8" fill="#20253a" /><circle cx="74" cy="81" r="5.8" fill="#20253a" /><circle cx="48" cy="79" r="1.8" fill="#fff" /><circle cx="76" cy="79" r="1.8" fill="#fff" /></g>
        </>
      )}
      {mood === "happy" && <path d="M48 97a12 11 0 0 0 24 0Z" fill="#20253a" />}
      {mood === "wow" && <ellipse cx="60" cy="104" rx="6" ry="8" fill="#20253a" />}
      {mood === "smug" && <path d="M52 99q10 7 18-3" stroke="#20253a" strokeWidth="5" strokeLinecap="round" fill="none" />}
      {mood === "cry" && <path d="M50 106q10-10 20 0" stroke="#20253a" strokeWidth="5" strokeLinecap="round" fill="none" />}
      {crown && <path d="M40 27 36 5l13 9L60 1l11 13 13-9-4 22Z" fill="#ffc53d" stroke="#fff" strokeWidth="4" strokeLinejoin="round" paintOrder="stroke" />}
    </svg>
  );
}

/** An item as a die-cut sticker: emoji art, a framed photo, or its first letter. Its name is always shown nearby, so it's decorative. */
export function Sticker({ item, style, className = "", lazy }: { item: Item; style?: CSSProperties; className?: string; lazy?: boolean }) {
  const [broken, setBroken] = useState("");
  // Uploads and logos are finished stickers, just like the emoji art.
  const src = artOf(item);
  if (src && broken !== src)
    return <img className={`sticker ${className}`} src={src} alt="" draggable={false} loading={lazy ? "lazy" : undefined} style={style} onError={() => setBroken(src)} />;
  // Drawn like the photo stickers, so a list can mix them.
  return (
    <svg className={`sticker letter-tile ${className}`} style={style} viewBox="0 0 480 480" aria-hidden="true">
      <rect x="25" y="32" width="430" height="430" rx="68" fill="#14172c" fillOpacity=".24" /><rect x="25" y="21" width="430" height="430" rx="68" fill="#fff" /><rect x="42" y="38" width="396" height="396" rx="52" fill={tileColor(item.name)} />
      <text x="240" y="248" textAnchor="middle" dominantBaseline="central" fontSize="220">{item.emoji ?? ([...item.name][0] ?? "?").toUpperCase()}</text>
    </svg>
  );
}

/** Three overlapping stickers, used on covers. */
export const Fan = ({ items, lazy }: { items: Item[]; lazy?: boolean }) => (
  <span className="fan">{[items[1], items[2], items[0]].filter(Boolean).map((x) => <Sticker key={x.name} item={x} lazy={lazy} />)}</span>
);

export const Rays = () => <span className="rays" aria-hidden="true" />;

export function Tile({ list: l, children }: { list: Pick<ListCard, "id" | "title" | "items" | "count" | "players">; children?: ReactNode }) {
  return (
    <span className="tile" style={posterVars(l.id)}>
      <Fan items={l.items} lazy />
      <strong>{l.title}</strong>
      <small>{children ?? <>{l.count} item{l.count !== 1 && "s"}{l.players > 0 && ` · ${l.players.toLocaleString("en")} played`}</>}</small>
    </span>
  );
}

export const ListGrid = ({ lists }: { lists: ListCard[] }) => (
  <ul className="grid">{lists.map((l) => <li key={l.id}><Link href={`/l/${l.id}`}><Tile list={l} /></Link></li>)}</ul>
);

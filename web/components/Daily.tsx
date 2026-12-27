"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { posterVars } from "@/lib/site";
import type { Daily as Data } from "@/lib/types";
import { Fan, Rays, Sticker } from "./bits";

export function Daily({ daily: d }: { daily: Data }) {
  const router = useRouter();
  const [left, setLeft] = useState("");
  useEffect(() => {
    const tick = () => {
      const m = Math.max(0, Math.floor((Date.parse(d.endsAt) - Date.now()) / 60_000));
      if (Date.parse(d.endsAt) <= Date.now()) return router.refresh();
      setLeft(m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);
    };
    tick();
    const t = setInterval(tick, 20_000);
    return () => clearInterval(t);
  }, [d.endsAt, router]);
  return (
    <section className="daily" style={posterVars(d.list.id)}>
      <Rays />
      <div className="words">
        <p className="kicker">Today's drop{left && <span>{left} left</span>}</p>
        <h1>{d.list.title}</h1>
        <p>{d.playersToday > 1 ? `${d.playersToday.toLocaleString("en")} people ranked it today` : "One list a day, the same for everyone"}</p>
        <div className="go">
          {d.played ? <Link className="btn sun" href={`/r/${d.played}`}>See your result</Link> : <Link className="btn sun" href={`/l/${d.list.id}/play`}>Play today's list</Link>}
          {d.streak > 0 && <span className="streak"><Sticker item={{ name: "", emoji: "🔥", image: null }} />{d.streak} day{d.streak > 1 && "s"}{!d.played && <small>Play to keep it</small>}</span>}
        </div>
      </div>
      <Fan items={d.list.items} />
    </section>
  );
}

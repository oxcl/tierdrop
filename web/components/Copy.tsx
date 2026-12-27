"use client";
import { useState } from "react";
import { SITE } from "@/lib/site";

export function ShareList({ id, title }: { id: string; title: string }) {
  const [done, setDone] = useState(false);
  const url = `${SITE}/l/${id}`;
  const go = async () => {
    if (navigator.share) return void navigator.share({ title, text: `${title}: what's your number one?`, url }).catch(() => {});
    await navigator.clipboard.writeText(url);
    setDone(true);
  };
  return <button className="btn glass small" onClick={go}>{done ? "Link copied" : "Share list"}</button>;
}

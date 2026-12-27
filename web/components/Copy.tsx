import { useSite } from "@/lib/router";
import { useState } from "react";

export function ShareList({ id, title }: { id: string; title: string }) {
  const [done, setDone] = useState(false);
  const { origin } = useSite();
  const url = `${origin}/l/${id}`;
  const go = async () => {
    if (navigator.share) return void navigator.share({ title, text: `${title}: what's your number one?`, url }).catch(() => {});
    await navigator.clipboard.writeText(url);
    setDone(true);
  };
  return <button className="btn glass small" onClick={go}>{done ? "Link copied" : "Share list"}</button>;
}

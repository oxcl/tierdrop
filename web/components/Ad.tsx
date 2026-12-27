import { useSite } from "@/lib/router";
import { useEffect, useRef, useState } from "react";

let script: HTMLScriptElement | null = null;

/** One ad from AdSense, or nothing at all until that's set up. Never put it where a game is being played: taps by accident break Google's rules. */
export function Ad() {
  const { ads } = useSite();
  const [blocked, setBlocked] = useState(false);
  const asked = useRef(false);
  const on = !!ads?.slot;
  useEffect(() => {
    if (!on || asked.current) return;
    asked.current = true;
    // Only pages with an ad load Google's script, so the games stay quick.
    if (!script) {
      script = Object.assign(document.createElement("script"), { async: true, src: `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ads!.client}`, crossOrigin: "anonymous" });
      document.head.appendChild(script);
    }
    script.addEventListener("error", () => { script = null; setBlocked(true); });
    ((window as any).adsbygoogle ??= []).push({});
  }, []);
  if (!on || blocked) return null;
  return (
    <aside className="ad" aria-label="Advertisement">
      <small>Advertisement</small>
      <ins className="adsbygoogle" style={{ display: "block" }} data-ad-client={ads!.client} data-ad-slot={ads!.slot} data-ad-format="auto" data-full-width-responsive="true" />
    </aside>
  );
}

import { useSite } from "@/lib/router";
import { useEffect, useRef } from "react";

/** Renders nothing until AdSense is configured. Never place it on the play screen (accidental taps break AdSense rules). */
export function Ad() {
  const { ads } = useSite();
  const pushed = useRef(false);
  useEffect(() => {
    if (!ads?.slot || pushed.current) return;
    pushed.current = true;
    ((window as any).adsbygoogle ??= []).push({});
  }, [ads]);
  if (!ads?.slot) return null;
  return (
    <aside className="ad">
      <small>Advertisement</small>
      <ins className="adsbygoogle" style={{ display: "block" }} data-ad-client={ads.client} data-ad-slot={ads.slot} data-ad-format="auto" data-full-width-responsive="true" />
    </aside>
  );
}

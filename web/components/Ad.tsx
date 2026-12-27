import { loadAds, showAd } from "@/lib/ads";
import { useSite } from "@/lib/router";
import { useEffect, useRef, useState } from "react";

/** One ad from AdSense, or nothing at all until that's set up. Never put it where a game is being played: taps by accident break Google's rules. */
export function Ad() {
  const { ads } = useSite();
  const [blocked, setBlocked] = useState(false);
  const asked = useRef(false);
  const on = !!ads?.slot;
  useEffect(() => {
    if (!on || asked.current) return;
    asked.current = true;
    loadAds(ads!, () => setBlocked(true));
    showAd();
  }, []);
  if (!on || blocked) return null;
  return (
    <aside className="ad" aria-label="Advertisement">
      <small>Advertisement</small>
      <ins className="adsbygoogle" style={{ display: "block" }} data-ad-client={ads!.client} data-ad-slot={ads!.slot} data-ad-format="auto" data-full-width-responsive="true" />
    </aside>
  );
}

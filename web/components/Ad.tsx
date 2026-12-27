"use client";
import { useEffect, useRef } from "react";

const CLIENT = process.env.NEXT_PUBLIC_ADSENSE_CLIENT;
const SLOT = process.env.NEXT_PUBLIC_ADSENSE_SLOT;

/** Renders nothing until AdSense is configured. Never place it on the play screen (accidental taps break AdSense rules). */
export function Ad() {
  const pushed = useRef(false);
  useEffect(() => {
    if (!CLIENT || !SLOT || pushed.current) return;
    pushed.current = true;
    ((window as any).adsbygoogle ??= []).push({});
  }, []);
  if (!CLIENT || !SLOT) return null;
  return (
    <aside className="ad">
      <small>Advertisement</small>
      <ins className="adsbygoogle" style={{ display: "block" }} data-ad-client={CLIENT} data-ad-slot={SLOT} data-ad-format="auto" data-full-width-responsive="true" />
    </aside>
  );
}

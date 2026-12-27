import type { Page } from "./page.ts";

type Ads = Page["site"]["ads"];
let script: HTMLScriptElement | null = null;
/** At most one full-screen ad in this many milliseconds. */
const EVERY = 60_000;
let shown = -EVERY;
const push = (what: object) => { ((window as any).adsbygoogle ??= []).push(what); };

/** Loads Google's script the first time a page has an ad. Pages without one, like the games, stay quick. */
export function loadAds(ads: NonNullable<Ads>, blocked?: () => void) {
  if (!script) {
    script = Object.assign(document.createElement("script"), { async: true, src: `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ads.client}`, crossOrigin: "anonymous" });
    document.head.appendChild(script);
    script.addEventListener("error", () => { script = null; });
    if (ads.full) push({ preloadAdBreaks: "on", sound: "on" });
  }
  if (blocked) script.addEventListener("error", blocked);
}
export const showAd = () => push({});

/** A full-screen ad after a finished game, when Google has one. It has to come from a tap. `then` always happens, once. */
export function between(ads: Ads, then: () => void) {
  if (!ads?.full || !script || performance.now() - shown < EVERY) return then();
  let left = false;
  const leave = () => { if (!left) { left = true; clearTimeout(late); then(); } };
  // An ad blocker can keep Google from ever answering.
  const late = setTimeout(leave, 1000);
  push({ type: "next", name: "after-game", beforeAd: () => { clearTimeout(late); shown = performance.now(); }, afterAd: () => { shown = performance.now(); }, adBreakDone: leave });
}

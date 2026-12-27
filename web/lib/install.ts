import { useSyncExternalStore } from "react";

type Ask = Event & { prompt: () => Promise<unknown>; userChoice: Promise<{ outcome: string }> };
/** What the browser hands over when the site can be installed. It works once. */
let ask: Ask | null = null;
let how: "ask" | "ios" | null = null;
const listeners = new Set<() => void>();
const set = (to: typeof how) => { how = to; listeners.forEach((f) => f()); };

/** Has to run early, because the browser only offers this once, soon after loading. */
export function watchInstall() {
  navigator.serviceWorker?.register("/sw.js").catch(() => {});
  // iPads say they're a Mac, but Macs have no touch screen.
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
  // The browsers inside other apps, like Instagram, can't add anything to the home screen.
  if (apple && /Safari\//.test(navigator.userAgent) && !(navigator as { standalone?: boolean }).standalone) how = "ios";
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); ask = e as Ask; set("ask"); });
  addEventListener("appinstalled", () => { ask = null; set(null); });
}

/** How this browser can install the site: by asking, by hand on an iPhone, or not at all, also when it already is. */
export const useInstall = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => how, () => null);
export async function install() {
  const now = ask;
  if (!now) return;
  ask = null;
  await now.prompt();
  await now.userChoice;
  // After a no the browser decides when it may be asked again, and then it says so.
  if (!ask) set(null);
}

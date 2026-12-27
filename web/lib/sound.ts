"use client";

const NAMES = ["tap", "pick", "drop", "tick", "swoosh", "hot", "slow", "roll", "third", "second", "win"] as const;
export type Sound = (typeof NAMES)[number];

let ctx: AudioContext | undefined;
const clips = new Map<Sound, AudioBuffer>();

export const muted = () => { try { return localStorage.getItem("muted") === "1"; } catch { return false; } };
export const setMuted = (m: boolean) => { try { localStorage.setItem("muted", m ? "1" : "0"); } catch {} };

/** Browsers only allow audio after a touch, so this runs on the first one. */
export function wake() {
  if (ctx || typeof AudioContext === "undefined") return void ctx?.resume();
  ctx = new AudioContext();
  for (const n of NAMES)
    fetch(`/s/${n}.mp3`).then((r) => r.arrayBuffer()).then((b) => ctx!.decodeAudioData(b)).then((b) => clips.set(n, b)).catch(() => {});
}

export function play(name: Sound, rate = 1) {
  const clip = clips.get(name);
  if (!ctx || !clip || muted()) return;
  const src = ctx.createBufferSource();
  src.buffer = clip;
  src.playbackRate.value = rate;
  src.connect(ctx.destination);
  src.start();
}

export const buzz = (ms: number | number[] = 12) => { try { navigator.vibrate?.(ms); } catch {} };

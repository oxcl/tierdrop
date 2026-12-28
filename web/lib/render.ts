/** The sound of a video, and turning one into a file. All of it happens on the device. */
import { FPS, type Film, type Images } from "./film.ts";
import type { Sound } from "./sound.ts";
import type { Pic } from "./types.ts";

const RATE = 48000;
const clips = new Map<Sound, Promise<AudioBuffer>>();
const clip = (name: Sound) => {
  if (!clips.has(name)) clips.set(name, fetch(`/s/${name}.mp3`).then((r) => r.arrayBuffer()).then((b) => new OfflineAudioContext(2, 1, RATE).decodeAudioData(b)));
  return clips.get(name)!;
};

/** The effects over a small beat of our own, so there's no music in it that belongs to somebody. */
export async function mixdown(film: Film): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(film.long * RATE), RATE);
  const out = ctx.createDynamicsCompressor();
  out.connect(ctx.destination);
  await Promise.all(film.cues.map(async ({ at, sound, rate }) => {
    const src = ctx.createBufferSource();
    src.buffer = await clip(sound);
    src.playbackRate.value = rate;
    src.connect(out);
    src.start(at);
  }));
  const hiss = ctx.createBuffer(1, RATE / 10, RATE);
  hiss.getChannelData(0).forEach((_, k, all) => { all[k] = Math.random() * 2 - 1; });
  const voice = (at: number, long: number, loud: number) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(loud, at); g.gain.exponentialRampToValueAtTime(0.001, at + long);
    g.connect(out);
    return g;
  };
  const beat = 0.5;
  for (let k = 0; k * beat < film.long - 0.6; k++) {
    const at = k * beat;
    const kick = ctx.createOscillator();
    kick.frequency.setValueAtTime(150, at); kick.frequency.exponentialRampToValueAtTime(42, at + 0.12);
    kick.connect(voice(at, 0.24, 0.5)); kick.start(at); kick.stop(at + 0.25);
    const hat = ctx.createBufferSource(), high = ctx.createBiquadFilter();
    hat.buffer = hiss; high.type = "highpass"; high.frequency.value = 7500;
    hat.connect(high).connect(voice(at + beat / 2, 0.06, 0.13)); hat.start(at + beat / 2);
    for (const half of [0, 1]) {
      const bass = ctx.createOscillator();
      bass.type = "triangle"; bass.frequency.value = [55, 55, 65.4, 49][Math.floor(k / 4) % 4] * (half ? 2 : 1);
      bass.connect(voice(at + (half * beat) / 2, 0.2, 0.22)); bass.start(at + (half * beat) / 2); bass.stop(at + (half * beat) / 2 + 0.22);
    }
  }
  return ctx.startRendering();
}

export async function load(pics: Pic[]): Promise<Images> {
  const all = await Promise.all(pics.map(async ({ src }) => {
    const img = new Image();
    img.src = src;
    return img.decode().then(() => [[src, img] as const], () => []);
  }));
  await document.fonts.load('900 100px "Nunito Variable"').catch(() => {});
  return new Map(all.flat());
}

/** Draws every frame and packs them up. Null when this browser can't make videos. `stopped` ends it early. */
export async function toFile(film: Film, canvas: HTMLCanvasElement, told: (part: number) => void, stopped: () => boolean): Promise<Blob | null> {
  // Only whoever makes a video needs any of this.
  const { AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, canEncodeAudio, getFirstEncodableVideoCodec } = await import("mediabunny");
  const { width, height } = canvas;
  const codec = await getFirstEncodableVideoCodec(["avc", "hevc", "vp9", "av1"], { width, height });
  if (!codec) return null;
  // Not every browser can write the sound that TikTok and Instagram want.
  if (!(await canEncodeAudio("aac"))) (await import("@mediabunny/aac-encoder")).registerAacEncoder();
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const video = new CanvasSource(canvas, { codec, bitrate: 9_000_000, keyFrameInterval: 2 });
  const audio = new AudioBufferSource({ codec: "aac", bitrate: 160_000 });
  output.addVideoTrack(video, { frameRate: FPS });
  output.addAudioTrack(audio);
  await output.start();
  await audio.add(await mixdown(film));
  const g = canvas.getContext("2d")!;
  const frames = Math.round(film.long * FPS);
  for (let k = 0; k < frames; k++) {
    if (stopped()) { await output.cancel(); return null; }
    film.draw(g, k / FPS);
    await video.add(k / FPS, 1 / FPS);
    if (k % 10 === 0) { told(k / frames); await new Promise((r) => setTimeout(r)); }
  }
  await output.finalize();
  return new Blob([target.buffer!], { type: "video/mp4" });
}

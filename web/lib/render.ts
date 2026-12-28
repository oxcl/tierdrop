/** Turning a film into a file, on the device. */
import { FPS, type Film, type Images } from "./film.ts";
import type { Pic } from "./types.ts";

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
  const { BufferTarget, CanvasSource, Mp4OutputFormat, Output, getFirstEncodableVideoCodec } = await import("mediabunny");
  const { width, height } = canvas;
  const codec = await getFirstEncodableVideoCodec(["avc", "hevc", "vp9", "av1"], { width, height });
  if (!codec) return null;
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const video = new CanvasSource(canvas, { codec, bitrate: 9_000_000, keyFrameInterval: 2 });
  output.addVideoTrack(video, { frameRate: FPS });
  await output.start();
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

import { dieCut } from "./diecut.ts";

/** Uploads are square stickers of this size. The server only takes these. */
const SIZE = 480;
const BORDER = 20;
const DROP = 13;
const FIT = SIZE - 2 * BORDER - 2 * DROP;

const sheet = (w: number, h = w) => {
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  return { canvas, ctx };
};

/**
 * Turns a picture into a finished sticker, right in the browser. Location data in the photo is gone afterwards.
 *
 * A picture with a see-through background gets a die-cut border around its shape. Any other picture becomes a print with rounded corners.
 */
export async function toSticker(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => new Promise<HTMLImageElement>((ok, no) => {
      // SVG logos only load this way.
      const el = new Image();
      el.onload = () => ok(el);
      el.onerror = () => no(new Error("That file isn't a picture we can read."));
      el.src = url;
    }));
    const [w, h] = [img.width || 512, img.height || 512];
    const scale = file.type === "image/svg+xml" ? 1024 / Math.max(w, h) : Math.min(1, 1024 / Math.max(w, h));
    const { canvas, ctx } = sheet(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const out = (file.type !== "image/jpeg" && cutout(canvas, ctx)) || print(canvas);
    // Safari can't write WebP and makes a PNG instead, which is fine too.
    return await new Promise((ok, no) => out.toBlob((b) => (b ? ok(b) : no(new Error("That picture didn't load."))), "image/webp", 0.88));
  } finally { URL.revokeObjectURL(url); }
}

/** The shape with a white border, or null when the picture has no see-through background. */
function cutout(pic: HTMLCanvasElement, ctx: CanvasRenderingContext2D): HTMLCanvasElement | null {
  const [w, h] = [pic.width, pic.height];
  const px = ctx.getImageData(0, 0, w, h).data;
  let [clear, ink, pale, l, t, r, b] = [0, 0, 0, w, h, -1, -1];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4;
      if (px[k + 3] < 40) { clear++; continue; }
      [l, t, r, b] = [Math.min(l, x), Math.min(t, y), Math.max(r, x), Math.max(b, y)];
      if (px[k + 3] > 128) { ink++; if (Math.min(px[k], px[k + 1], px[k + 2]) > 215) pale++; }
    }
  if (clear < w * h * 0.02 || r < 0) return null;
  const { canvas, ctx: to } = sheet(SIZE);
  const at = (SIZE - FIT) / 2;
  let room = FIT;
  // White logos go on a dark tile, or nobody would see them.
  if (pale > ink * 0.8) {
    to.fillStyle = "#20253a";
    to.beginPath();
    to.roundRect(at, at - 5, FIT, FIT, 64);
    to.fill();
    room = FIT * 0.7;
  }
  const [cw, ch] = [r - l + 1, b - t + 1];
  const s = room / Math.max(cw, ch);
  to.drawImage(pic, l, t, cw, ch, (SIZE - cw * s) / 2, (SIZE - ch * s) / 2 - 5, cw * s, ch * s);
  to.putImageData(new ImageData(dieCut(to.getImageData(0, 0, SIZE, SIZE).data, SIZE, BORDER, DROP, true), SIZE), 0, 0);
  return canvas;
}

/** A print that keeps the picture's shape: scenes stay wide and portraits stay tall. Only extreme shapes are cropped. */
function print(pic: HTMLCanvasElement): HTMLCanvasElement {
  const [w, h] = [pic.width, pic.height];
  const shape = Math.min(1.78, Math.max(0.72, w / h));
  const room = SIZE - 2 * BORDER;
  const [pw, ph] = shape > 1 ? [room, room / shape] : [room * shape, room];
  const [x, y] = [(SIZE - pw) / 2, (SIZE - ph) / 2 - 4];
  const { canvas, ctx } = sheet(SIZE);
  const card = (dy: number, grow: number, radius: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x - grow, y - grow + dy, pw + 2 * grow, ph + 2 * grow, radius);
    ctx.fill();
  };
  card(11, 15, 48, "rgba(20, 23, 44, .24)");
  card(0, 15, 48, "#fff");
  ctx.beginPath();
  ctx.roundRect(x, y, pw, ph, 34);
  ctx.clip();
  const s = Math.max(pw / w, ph / h);
  // Faces are near the top of tall pictures, so more is cut from the bottom.
  ctx.drawImage(pic, x + (pw - w * s) / 2, y + (ph - h * s) * 0.25, w * s, h * s);
  return canvas;
}

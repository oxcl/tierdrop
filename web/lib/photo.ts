import sharp from "sharp";
import { subject } from "./cutout.ts";
import { dieCut } from "./sticker.ts";

/**
 * Turns any uploaded picture into a finished sticker, so clients can show it exactly like the emoji art.
 *
 * cut: the subject or logo with a white die-cut border. photo: the whole picture as a print, in its own shape.
 */
export type Looks = { cut: Buffer | null; photo: Buffer; best: "cut" | "photo" };

const SIZE = 480;
const BORDER = 20;
const DROP = 13;
const ART = SIZE - 2 * BORDER - 2 * DROP;
const INK = "#20253a";

type Pic = { data: Buffer; w: number; h: number };
const open = (p: Pic) => sharp(p.data, { raw: { width: p.w, height: p.h, channels: 4 } });

export async function looks(bytes: Buffer): Promise<Looks> {
  const { data, info } = await sharp(bytes, { limitInputPixels: 40_000_000 }).rotate().resize(1024, 1024, { fit: "inside", withoutEnlargement: true }).toColourspace("srgb").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let pic: Pic = { data, w: info.width, h: info.height };

  let clear = 0;
  for (let k = 3; k < data.length; k += 4) if (data[k] < 40) clear++;
  if (clear > pic.w * pic.h * 0.02) return logo(await trim(pic));

  const flat = flatBorder(pic);
  if (flat && Math.min(...flat) > 236) {
    const cut = await trim(whiten(pic, flat));
    if (cut.w > 8 && cut.h > 8) return logo(cut);
  }
  // Letters on a coloured background: the background is part of the logo.
  if (flat) return { cut: null, photo: await print(pic), best: "photo" };

  pic = await unbar(pic);
  const photo = await print(pic);
  const rgb = await open(pic).removeAlpha().raw().toBuffer();
  const found = await subject(rgb, pic.w, pic.h);
  if (!found) return { cut: null, photo, best: "photo" };
  const side = Math.sqrt(found.mask.length);
  const alpha = await sharp(found.mask, { raw: { width: side, height: side, channels: 1 } }).resize(pic.w, pic.h, { fit: "fill", kernel: "cubic" }).extractChannel(0).raw().toBuffer();
  const lifted = Buffer.from(pic.data);
  for (let k = 0; k < alpha.length; k++) lifted[k * 4 + 3] = alpha[k];
  // A wide picture is usually a scene, and then the surroundings are the point.
  return { cut: await cutout(await trim({ ...pic, data: lifted })), photo, best: found.sure && pic.w / pic.h < 1.6 ? "cut" : "photo" };
}

/** Something that already has its own outline. White logos go on a dark tile, or nobody would see them. */
async function logo(art: Pic): Promise<Looks> {
  let [ink, pale] = [0, 0];
  for (let k = 0; k < art.data.length; k += 4) if (art.data[k + 3] > 128) { ink++; if (Math.min(art.data[k], art.data[k + 1], art.data[k + 2]) > 215) pale++; }
  const white = pale > ink * 0.8;
  const side = Math.round(ART * 0.7);
  const small = await open(art).resize(side, side, { fit: "contain", background: "#0000" }).png().toBuffer();
  const pad = Math.floor((ART - side) / 2);
  const tile = await sharp({ create: { width: ART, height: ART, channels: 4, background: white ? INK : "#fff" } }).composite([{ input: small, left: pad, top: pad }]).raw().toBuffer();
  const photo = await print({ data: tile, w: ART, h: ART });
  return white ? { cut: null, photo, best: "photo" } : { cut: await cutout(art), photo, best: "cut" };
}

async function cutout(art: Pic): Promise<Buffer> {
  const at = BORDER + DROP;
  const placed = await open(art).resize(ART, ART, { fit: "contain", background: "#0000" }).extend({ top: at - 5, bottom: SIZE - ART - at + 5, left: at, right: SIZE - ART - at, background: "#0000" }).raw().toBuffer();
  return dieCut(placed, SIZE, BORDER, DROP, true);
}

/** A print with rounded corners. Scenes stay wide and portraits stay tall. Only extreme shapes are cropped, around what draws the eye. */
async function print(pic: Pic): Promise<Buffer> {
  const shape = Math.min(1.78, Math.max(0.72, pic.w / pic.h));
  const room = SIZE - 2 * BORDER;
  const [w, h] = [Math.round(shape > 1 ? room : room * shape), Math.round(shape > 1 ? room / shape : room)];
  const [x, y] = [Math.round((SIZE - w) / 2), Math.round((SIZE - h) / 2) - 4];
  const rect = (dx: number, dy: number, grow: number, r: number, fill: string) => `<rect x="${x - grow + dx}" y="${y - grow + dy}" width="${w + 2 * grow}" height="${h + 2 * grow}" rx="${r}" ${fill}/>`;
  const svg = (inner: string, sw = SIZE, sh = SIZE) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${sw}" height="${sh}">${inner}</svg>`);
  const inside = await open(pic).flatten({ background: "#fff" }).resize(w, h, { fit: "cover", position: sharp.strategy.attention }).ensureAlpha()
    .composite([{ input: svg(`<rect width="${w}" height="${h}" rx="34"/>`, w, h), blend: "dest-in" }]).png().toBuffer();
  return sharp(svg(rect(0, 11, 15, 48, 'fill="#14172c" fill-opacity=".24"') + rect(0, 0, 15, 48, 'fill="#fff"'))).composite([{ input: inside, left: x, top: y }]).webp({ quality: 88 }).toBuffer();
}

/** Cuts away empty space around the shape. */
async function trim(p: Pic): Promise<Pic> {
  let [l, t, r, b] = [p.w, p.h, -1, -1];
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.data[(y * p.w + x) * 4 + 3] > 24) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
  if (r < 0) return p;
  const { data, info } = await open(p).extract({ left: l, top: t, width: r - l + 1, height: b - t + 1 }).raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

/** The colour all around the edge, if it's one flat colour. */
function flatBorder(p: Pic): number[] | null {
  const ring: number[] = [];
  for (let x = 0; x < p.w; x++) ring.push(x, (p.h - 1) * p.w + x);
  for (let y = 0; y < p.h; y++) ring.push(y * p.w, y * p.w + p.w - 1);
  const mid = [0, 1, 2].map((c) => ring.map((k) => p.data[k * 4 + c]).sort((x, y) => x - y)[ring.length >> 1]);
  const same = ring.filter((k) => mid.every((m, c) => Math.abs(p.data[k * 4 + c] - m) < 8)).length;
  return same > ring.length * 0.97 ? mid : null;
}

/** Makes the plain background see-through, starting from the edges so that white inside the logo stays. */
function whiten(p: Pic, bg: number[]): Pic {
  const data = Buffer.from(p.data);
  const far = (k: number) => Math.max(...bg.map((m, c) => Math.abs(p.data[k * 4 + c] - m)));
  const seen = new Uint8Array(p.w * p.h);
  const todo: number[] = [];
  const visit = (k: number) => { if (!seen[k]) { seen[k] = 1; todo.push(k); } };
  for (let x = 0; x < p.w; x++) { visit(x); visit((p.h - 1) * p.w + x); }
  for (let y = 0; y < p.h; y++) { visit(y * p.w); visit(y * p.w + p.w - 1); }
  while (todo.length) {
    const k = todo.pop()!;
    const d = far(k);
    data[k * 4 + 3] = Math.min(255, Math.max(0, (d - 10) * 5));
    if (d > 40) continue;
    const x = k % p.w;
    if (x) visit(k - 1);
    if (x < p.w - 1) visit(k + 1);
    if (k >= p.w) visit(k - p.w);
    if (k < p.w * (p.h - 1)) visit(k + p.w);
  }
  return { ...p, data };
}

/** Takes the black bars off a film still. */
async function unbar(p: Pic): Promise<Pic> {
  const dark = (from: number, step: number, count: number) => { let n = 0; for (let k = 0; k < count; k++) { const at = (from + k * step) * 4; if (Math.max(p.data[at], p.data[at + 1], p.data[at + 2]) < 26) n++; } return n > count * 0.99; };
  const run = (size: number, line: (k: number) => boolean) => { let k = 0; while (k < size * 0.3 && line(k)) k++; return k; };
  const top = run(p.h, (k) => dark(k * p.w, 1, p.w));
  const bottom = run(p.h, (k) => dark((p.h - 1 - k) * p.w, 1, p.w));
  const left = run(p.w, (k) => dark(k, p.w, p.h));
  const right = run(p.w, (k) => dark(p.w - 1 - k, p.w, p.h));
  // Bars come in pairs. A dark sky on one side is just a dark sky.
  const [v, s] = [Math.min(top, bottom) > p.h * 0.02, Math.min(left, right) > p.w * 0.02];
  if (!v && !s) return p;
  const box = { left: s ? left : 0, top: v ? top : 0, width: p.w - (s ? left + right : 0), height: p.h - (v ? top + bottom : 0) };
  return { data: await open(p).extract(box).raw().toBuffer(), w: box.width, h: box.height };
}

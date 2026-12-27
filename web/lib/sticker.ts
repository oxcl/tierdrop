import { readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const ART = join(process.cwd(), "node_modules/@lobehub/fluent-emoji-3d/assets");
const SIZE = 320;
const ART_SIZE = 256;
const BORDER = 14;
const DROP = 9;
const SHADE = [20, 23, 44];
const cache = new Map<string, Promise<Buffer>>();

/** Emoji art as a die-cut sticker: white border, soft drop shadow, transparent around it. Null when there's no art for it. */
export async function sticker(emoji: string): Promise<Buffer | null> {
  const file = find(emoji);
  if (!file) return null;
  let hit = cache.get(file);
  if (!hit) cache.set(file, (hit = draw(file)));
  return hit;
}

// Looking names up in the real list of files means only real art is ever drawn or cached.
let files: Set<string> | undefined;
function find(emoji: string) {
  files ??= new Set(readdirSync(ART));
  const code = [...emoji.slice(0, 40)].map((c) => c.codePointAt(0)!.toString(16)).join("-");
  // Text and keyboards disagree about the invisible "show as picture" mark, so try each spelling.
  const bare = code.replaceAll("-fe0f", "");
  return [code, bare, `${bare}-fe0f`, bare.replace(/^([0-9a-f]+)/, "$1-fe0f")].map((x) => `${x}.webp`).find((x) => files!.has(x));
}

async function draw(file: string): Promise<Buffer> {
  const art = await readFile(join(ART, file));
  const pad = (SIZE - ART_SIZE) / 2;
  const placed = await sharp(art).resize(ART_SIZE, ART_SIZE).extend({ top: pad - 4, bottom: pad + 4, left: pad, right: pad, background: "#0000" }).ensureAlpha().raw().toBuffer();
  return dieCut(placed, SIZE, BORDER, DROP);
}

/** Gives art on a transparent square its white border and drop shadow. [solid] also fills holes in the shape, as a real sticker would. */
export function dieCut(placed: Buffer, size: number, border: number, drop: number, solid = false): Promise<Buffer> {
  const plate = grow(placed, size, border);
  if (solid) fillHoles(plate, size);
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const at = y * size + x;
      const shade = y >= drop ? plate[at - drop * size] * 0.24 : 0;
      const white = plate[at];
      const ink = placed[at * 4 + 3] / 255;
      // Shadow, then the white plate, then the art.
      const base = white + shade * (1 - white);
      const alpha = ink + base * (1 - ink);
      for (let c = 0; c < 3; c++) {
        const under = base ? (255 * white + SHADE[c] * shade * (1 - white)) / base : 0;
        out[at * 4 + c] = alpha ? (placed[at * 4 + c] * ink + under * base * (1 - ink)) / alpha : 0;
      }
      out[at * 4 + 3] = alpha * 255;
    }
  return sharp(out, { raw: { width: size, height: size, channels: 4 } }).webp({ quality: 90 }).toBuffer();
}

/** Coverage (0..1) of the art's silhouette grown by [border] pixels in every direction. */
function grow(rgba: Buffer, size: number, border: number): Float32Array {
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < size && y < size && rgba[(y * size + x) * 4 + 3] > 110;
  const out = new Float32Array(size * size);
  const reach = border + 1;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      if (!solid(x, y)) continue;
      out[y * size + x] = 1;
      if (solid(x - 1, y) && solid(x + 1, y) && solid(x, y - 1) && solid(x, y + 1)) continue;
      for (let dy = -reach; dy <= reach; dy++)
        for (let dx = -reach; dx <= reach; dx++) {
          const [px, py] = [x + dx, y + dy];
          if (px < 0 || py < 0 || px >= size || py >= size) continue;
          const cover = Math.min(1, border + 0.5 - Math.hypot(dx, dy));
          if (cover > out[py * size + px]) out[py * size + px] = cover;
        }
    }
  return out;
}

function fillHoles(plate: Float32Array, size: number) {
  const outside = new Uint8Array(size * size);
  const todo = [0];
  outside[0] = 1;
  while (todo.length) {
    const at = todo.pop()!;
    const x = at % size;
    for (const [next, ok] of [[at - 1, x > 0], [at + 1, x < size - 1], [at - size, at >= size], [at + size, at < size * (size - 1)]] as const)
      if (ok && !outside[next] && plate[next] < 1) { outside[next] = 1; todo.push(next); }
  }
  for (let k = 0; k < plate.length; k++) if (!outside[k]) plate[k] = 1;
}

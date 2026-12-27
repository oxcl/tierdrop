// Draws every emoji and logo as a sticker into public/, so the site serves them as plain files. Runs before dev and build, and takes a minute the first time.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp, { type Sharp } from "sharp";
import { dieCut } from "../lib/diecut.ts";
import { key } from "../lib/logos.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const ART = join(root, "node_modules/@lobehub/fluent-emoji-3d/assets");
const lock = JSON.parse(readFileSync(join(root, "package-lock.json"), "utf8")).packages;
const stamp = createHash("sha256").update(["scripts/stickers.ts", "lib/diecut.ts"].map((f) => readFileSync(join(root, f), "utf8")).join() + ["@lobehub/fluent-emoji-3d", "@iconify-json/logos", "simple-icons"].map((p) => lock[`node_modules/${p}`]?.version).join()).digest("hex");
const mark = join(root, "public/e/.stamp");
if (existsSync(mark) && readFileSync(mark, "utf8") === stamp) process.exit(0);

const SIZE = 320;
const FIT = 256;
const pad = (SIZE - FIT) / 2;
const INK = "#20253a";
type Pic = { data: Buffer; info: { width: number; height: number } };
const raw = (s: Sharp) => s.ensureAlpha().raw().toBuffer({ resolveWithObject: true }) as Promise<Pic>;
const webp = (data: Uint8ClampedArray | Buffer, to: string) => sharp(data, { raw: { width: SIZE, height: SIZE, channels: 4 } }).webp({ quality: 90, effort: 3 }).toFile(to);
const place = (s: Sharp, fit: number) => { const p = (SIZE - fit) / 2; return raw(s.resize(fit, fit, { fit: "contain", background: "#0000" }).extend({ top: p - 4, bottom: p + 4, left: p, right: p, background: "#0000" })); };

for (const dir of ["e", "logo"]) { rmSync(join(root, "public", dir), { recursive: true, force: true }); mkdirSync(join(root, "public", dir)); }
const jobs: (() => Promise<unknown>)[] = [];

for (const file of readdirSync(ART))
  jobs.push(async () => {
    const { data } = await place(sharp(join(ART, file)), FIT);
    await webp(dieCut(data, SIZE, 14, 9), join(root, "public/e", `${basename(file, ".webp").split("-").filter((c) => c !== "fe0f").join("-")}.webp`));
  });

/** Full-colour logos come from gilbarbara/logos, the rest are one-colour marks from Simple Icons. Both sets are CC0. The brands still own their logos. */
const logos = new Map<string, { svg: string; colour: boolean }>();
for (const i of Object.values(await import("simple-icons")) as { title: string; hex: string; path: string }[])
  if (i?.path) logos.set(key(i.title), { colour: false, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 24 24"><path fill="#${i.hex}" d="${i.path}"/></svg>` });
const set = JSON.parse(readFileSync(join(root, "node_modules/@iconify-json/logos/icons.json"), "utf8"));
// Icons beat wordmarks, because thin lettering is hard to read on a small sticker.
const names = Object.keys(set.icons);
for (const n of [...names.filter((x) => !x.endsWith("-icon")), ...names.filter((x) => x.endsWith("-icon"))]) {
  if (n.includes("monochrome")) continue;
  const { body, width: w = set.width ?? 256, height: h = set.height ?? 256 } = set.icons[n];
  const id = key(n.replace(/-icon$/, ""));
  if (w > h * 1.9 && logos.has(id)) continue;
  const scale = 600 / Math.max(w, h);
  logos.set(id, { colour: true, svg: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w * scale}" height="${h * scale}" viewBox="0 0 ${w} ${h}">${body}</svg>` });
}
const known: Record<string, 0 | 1> = {};
for (const [id, { svg, colour }] of logos)
  jobs.push(async () => {
    const to = join(root, "public/logo", `${id}.webp`);
    let art: Pic;
    try { art = await raw(sharp(Buffer.from(svg)).trim({ background: "#0000", threshold: 5 })); } catch { return; }
    let [ink, pale] = [0, 0];
    for (let k = 0; k < art.data.length; k += 4) if (art.data[k + 3] > 128) { ink++; if (Math.min(art.data[k], art.data[k + 1], art.data[k + 2]) > 215) pale++; }
    if (!ink) return;
    const pic = () => sharp(art.data, { raw: { width: art.info.width, height: art.info.height, channels: 4 } });
    // White logos go on a dark tile, or nobody would see them.
    const dark = pale > ink * 0.8;
    const tile = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}"><rect x="${pad}" y="${pad - 4}" width="${FIT}" height="${FIT}" rx="40" fill="${INK}"/></svg>`;
    const { data } = dark ? await raw(sharp(Buffer.from(tile)).composite([{ input: (await place(pic(), 180)).data, raw: { width: SIZE, height: SIZE, channels: 4 } }])) : await place(pic(), FIT);
    await webp(dieCut(data, SIZE, 14, 9, true), to);
    known[id] = colour ? 1 : 0;
  });

const total = jobs.length;
console.log(`Drawing ${total} stickers…`);
await Promise.all(Array.from({ length: 8 }, async () => { for (let job; (job = jobs.pop()); ) await job(); }));
writeFileSync(join(root, "lib/logos.json"), JSON.stringify(Object.fromEntries(Object.entries(known).sort(([x], [y]) => (x < y ? -1 : 1)))));
writeFileSync(mark, stamp);
console.log("Stickers ready.");

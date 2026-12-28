import { LONGEST, MOST_BYTES, moves } from "./moving.ts";
import { nameFrom } from "./names.ts";
import type { PhotoSet, Pic } from "./types.ts";

/** Photos picked on this device, by their address on the page. Nothing is sent anywhere until someone asks for a link. */
export const blobs = new Map<string, Blob>();
/** The set someone made here and is playing without publishing it. It's gone after a reload. */
export const local: { set: PhotoSet | null } = { set: null };

/** Whether it stops moving here, because it's too big to send. */
export const stops = async (file: File) => file.size > MOST_BYTES && moves(new Uint8Array(await file.slice(0, 32).arrayBuffer()));

/** A phone's own photos are huge and slow to paint, so the games use smaller copies. Where it was taken is gone from those too. Ones that move stay as they are. */
export async function shrink(file: File): Promise<Pic> {
  const full = await createImageBitmap(file, { imageOrientation: "from-image" });
  const wide = full.width / full.height > 1.1;
  const done = (blob: Blob): Pic => {
    const src = URL.createObjectURL(blob);
    blobs.set(src, blob);
    return { name: nameFrom(file.name), src, at: wide ? undefined : "50% 25%", wide, safe: true };
  };
  if (file.size <= MOST_BYTES && Math.max(full.width, full.height) <= LONGEST && moves(new Uint8Array(await file.slice(0, 32).arrayBuffer()))) { full.close(); return done(file); }
  const z = Math.min(1, 1200 / Math.max(full.width, full.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(full.width * z)), height: Math.max(1, Math.round(full.height * z)) });
  const g = canvas.getContext("2d")!;
  // JPEG has no see-through parts, so they turn into the colour of the page.
  g.fillStyle = "#0c0c10";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(full, 0, 0, canvas.width, canvas.height);
  full.close();
  return done(await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("That photo didn't load."))), "image/jpeg", 0.84)));
}

/** "Jennie 1" and "Jennie 2" are two photos of Jennie, and so are two called "Jennie". "iPhone 15" and "iPhone 16" are two phones. */
export function together(pics: Pic[]): Pic[] {
  const base = (p: Pic) => p.name.replace(/ \d{1,2}$/, "");
  const groups = new Map<string, Pic[]>();
  for (const p of pics) if (p.name) groups.set(base(p), [...(groups.get(base(p)) ?? []), p]);
  const same = (g: Pic[]) => {
    const n = g.map((p) => Number(p.name.slice(base(p).length)) || 1).sort((a, b) => a - b);
    return g.length > 1 && (new Set(g.map((p) => p.name)).size === 1 || n.every((x, k) => x === k + 1));
  };
  return pics.flatMap((p) => {
    const g = groups.get(base(p));
    if (!p.name || !g || !same(g)) return [p];
    const [first, ...more] = [...g].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    return p === g[0] ? [{ ...first, name: base(first), more }] : [];
  });
}


import { nameFrom } from "./names.ts";
import type { PhotoSet, Pic } from "./types.ts";

/** Photos picked on this device, by their address on the page. Nothing is sent anywhere until someone asks for a link. */
export const blobs = new Map<string, Blob>();
/** The set someone made here and is playing without publishing it. It's gone after a reload. */
export const local: { set: PhotoSet | null } = { set: null };

/** A phone's own photos are huge and slow to paint, so the games use smaller copies. Where it was taken is gone from those too. */
export async function shrink(file: File): Promise<Pic> {
  const full = await createImageBitmap(file, { imageOrientation: "from-image" });
  const wide = full.width / full.height > 1.1;
  const z = Math.min(1, 1200 / Math.max(full.width, full.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(full.width * z)), height: Math.max(1, Math.round(full.height * z)) });
  const g = canvas.getContext("2d")!;
  // JPEG has no see-through parts, so they turn into the colour of the page.
  g.fillStyle = "#0c0c10";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(full, 0, 0, canvas.width, canvas.height);
  full.close();
  const blob = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("That photo didn't load."))), "image/jpeg", 0.84));
  const src = URL.createObjectURL(blob);
  blobs.set(src, blob);
  return { name: nameFrom(file.name), src, at: wide ? undefined : "50% 25%", wide };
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


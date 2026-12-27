import { sticker } from "@/lib/sticker";

export async function GET(_: Request, { params }: { params: Promise<{ emoji: string }> }) {
  let emoji = "";
  try { emoji = decodeURIComponent((await params).emoji); } catch {}
  const png = emoji.length <= 40 ? await sticker(emoji) : null;
  if (!png) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(png), { headers: { "content-type": "image/webp", "cache-control": "public, max-age=31536000, immutable" } });
}

import QRCode from "qrcode";
import { SITE } from "@/lib/site";

/** The invite as a QR code. Drawn without looking the party up, since the code is all it says. */
export async function GET(_: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^[A-Z]{4}$/.test(code)) return new Response("Not found", { status: 404 });
  const png = await QRCode.toBuffer(`${SITE}/p/${code}`, { width: 480, margin: 2, color: { dark: "#20253a", light: "#ffffff" } });
  return new Response(new Uint8Array(png), { headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } });
}

import "@fontsource-variable/fredoka";
import "@fontsource-variable/nunito";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import Script from "next/script";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: "Tierdrop: tier lists you play", template: "%s | Tierdrop" },
  description: "Quick games in, your ranking out. Then find out who disagrees.",
  openGraph: { siteName: "Tierdrop", type: "website" },
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ffffff" }, { media: "(prefers-color-scheme: dark)", color: "#12142a" }], colorScheme: "light dark", viewportFit: "cover" };

export default function Layout({ children }: { children: React.ReactNode }) {
  const ads = process.env.NEXT_PUBLIC_ADSENSE_CLIENT;
  return (
    <html lang="en">
      <body>
        <nav className="top">
          <Link href="/" className="logo"><img src="/icon.svg" alt="" width={30} height={35} />tierdrop</Link>
          <span><Link href="/me">You</Link><Link href="/create" className="btn small">Make a list</Link></span>
        </nav>
        {children}
        <footer className="foot"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></footer>
        {ads && <Script async src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ads}`} crossOrigin="anonymous" />}
      </body>
    </html>
  );
}

import { useEffect } from "react";
import type { Page, View } from "@/lib/page";
import { Link, type Router, SiteContext } from "@/lib/router";
import { Arcade } from "./Arcade";
import { Creator } from "./Creator";
import { Privacy, Terms } from "./legal";
import { Me } from "./Me";
import { Group, Home, ListPage, NoParty, NotFound } from "./pages";
import { Party } from "./Party";
import { Player } from "./Player";
import { ResultView } from "./ResultView";

function Show({ view: v }: { view: View }) {
  switch (v.kind) {
    case "home": return <Home {...v} />;
    case "list": return <ListPage {...v} />;
    case "play": return <Player list={v.list} vs={v.vs} />;
    case "result": return <ResultView result={v.result} mine={v.mine} fresh={v.fresh} />;
    case "group": return <Group {...v} />;
    case "party": return <Party initial={v.party} name={v.name} />;
    case "create": return <Creator />;
    case "games": return <Arcade />;
    case "me": return <Me />;
    case "privacy": return <Privacy />;
    case "terms": return <Terms />;
    case "noparty": return <NoParty />;
    case "gone": return <NotFound />;
  }
}

/** The whole site. The Worker renders it once for a quick start, then the browser takes over. */
export function App({ page, router, visit = 0 }: { page: Page; router: Router; visit?: number }) {
  const ads = page.site.ads?.client;
  useEffect(() => {
    if (!ads) return;
    const s = Object.assign(document.createElement("script"), { async: true, src: `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ads}`, crossOrigin: "anonymous" });
    document.head.appendChild(s);
  }, [ads]);
  return (
    <SiteContext value={{ router, site: page.site }}>
      <nav className="top">
        <Link href="/" className="logo"><img src="/icon.svg" alt="" width={30} height={35} />tierdrop</Link>
        <span><Link href="/me">You</Link><Link href="/create" className="btn small">Make a list</Link></span>
      </nav>
      <Show key={visit} view={page.view} />
      <footer className="foot"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></footer>
    </SiteContext>
  );
}

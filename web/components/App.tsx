import type { Page, View } from "@/lib/page";
import { Link, type Router, SiteContext, useRouter } from "@/lib/router";
import { Bar } from "./Bar";
import { Create } from "./Create";
import { DuelPage } from "./Duel";
import { PersonPage } from "./Person";
import { Home } from "./Home";
import { Privacy, Terms } from "./legal";
import { Me } from "./Me";
import { ResultPage, SetPage } from "./Set";
import { Tug } from "./Tug";
import { VideoPage } from "./Video";

function Rope({ code }: { code: string }) {
  const router = useRouter();
  const set = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("set");
  return (
    <main className="arc">
      <Bar title="Tug of war" leave={() => router.push(set ? `/set/${set}` : "/")} />
      <Tug code={code} set={set} leave={() => router.push(set ? `/set/${set}` : "/")} />
    </main>
  );
}

function Show({ view: v }: { view: View }) {
  switch (v.kind) {
    case "home": return <Home {...v} />;
    case "duel": return <DuelPage {...v} />;
    case "person": return <PersonPage {...v} />;
    case "set": return <SetPage {...v} />;
    case "video": return <VideoPage {...v} />;
    case "result": return <ResultPage result={v.result} />;
    case "tug": return <Rope code={v.code} />;
    case "create": return <Create />;
    case "me": return <Me />;
    case "privacy": return <Privacy />;
    case "terms": return <Terms />;
    case "gone": return <main className="page"><h1>This one's gone</h1><p>It may have been deleted, or the link is wrong.</p><Link className="a-btn" href="/">See what's trending</Link></main>;
  }
}

/** The whole site. The Worker renders it once for a quick start, then the browser takes over. */
export function App({ page, router, visit = 0 }: { page: Page; router: Router; visit?: number }) {
  return (
    <SiteContext value={{ router, site: page.site }}>
      <nav className="top"><Link href="/"><img src="/icon.svg" alt="" width={24} height={28} />ZuzuPick</Link><span><Link className="make" href="/create">+ Create</Link><Link href="/me">You</Link></span></nav>
      <Show key={visit} view={page.view} />
      <footer className="foot"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></footer>
    </SiteContext>
  );
}

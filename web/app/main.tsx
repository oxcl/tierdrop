import "@fontsource-variable/nunito";
import "./globals.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { hydrateRoot } from "react-dom/client";
import type { Page } from "@/lib/page";
import type { Router } from "@/lib/router";
import { App } from "@/components/App";
import { watchInstall } from "@/lib/install";

const load = async (to: string): Promise<Page> => {
  const res = await fetch(`/_page${to}`);
  if (!res.headers.get("content-type")?.startsWith("application/json")) throw new Error("Not a page");
  return res.json();
};

function Site({ first }: { first: Page }) {
  const [{ page, visit }, show] = useState({ page: first, visit: 0 });
  const latest = useRef(0);
  const router = useMemo<Router>(() => {
    const go = async (to: string, how: "push" | "replace" | "stay") => {
      const mine = ++latest.current;
      try {
        const page = await load(to);
        // A newer click wins.
        if (mine !== latest.current) return;
        if (how === "push") history.pushState(null, "", page.path);
        else history.replaceState(null, "", page.path);
        document.title = page.title;
        show((old) => ({ page, visit: old.visit + 1 }));
        if (how !== "stay") scrollTo(0, 0);
      } catch { location.assign(to); }
    };
    return { push: (to) => void go(to, "push"), replace: (to) => void go(to, "replace"), refresh: () => void go(location.pathname + location.search, "stay") };
  }, []);
  useEffect(() => {
    addEventListener("popstate", router.refresh);
    return () => removeEventListener("popstate", router.refresh);
  }, [router]);
  return <App page={page} router={router} visit={visit} />;
}

watchInstall();
hydrateRoot(document.getElementById("root")!, <Site first={JSON.parse(document.getElementById("data")!.textContent!)} />);

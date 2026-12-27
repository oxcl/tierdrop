import { type AnchorHTMLAttributes, createContext, useContext } from "react";
import type { Page } from "./page.ts";

export type Router = { push: (to: string) => void; replace: (to: string) => void; refresh: () => void };

/** What every page can use: moving around, and where the site lives. */
export const SiteContext = createContext<{ router: Router; site: Page["site"] }>(null!);
export const useRouter = () => useContext(SiteContext).router;
export const useSite = () => useContext(SiteContext).site;

/** A link that swaps the page without reloading, so sound keeps working. Without script it's a normal link. */
export function Link({ href, onClick, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const router = useRouter();
  return (
    <a {...rest} href={href} onClick={(e) => {
      onClick?.(e);
      if (e.defaultPrevented || rest.target || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      router.push(href);
    }} />
  );
}

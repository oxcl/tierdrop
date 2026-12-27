// Shows a page of our own when there's no connection. Everything else goes to the network as always, so nobody gets stuck on an old version.
const PAGE = "/offline.html";
addEventListener("install", (e) => { skipWaiting(); e.waitUntil(caches.open("offline").then((c) => c.add(new Request(PAGE, { cache: "reload" })))); });
// Preloading asks for the page while this file is still starting up, so it costs no time.
addEventListener("activate", (e) => e.waitUntil(Promise.all([registration.navigationPreload?.enable(), clients.claim()])));
addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate") return;
  e.respondWith((async () => {
    try { return (await e.preloadResponse) ?? (await fetch(e.request)); } catch { return (await caches.match(PAGE)) ?? Response.error(); }
  })());
});

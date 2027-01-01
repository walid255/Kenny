"use strict";
// Loaded by /sw.js, which sets VERSION. Keeps opened pages on the device so that they work without internet.
const PAGES = "pages-" + VERSION, FILES = "files-" + VERSION;
const asset = (name) => `/assets/${name}?v=${VERSION}`;
const CORE = [asset("site.css"), asset("site.js"), asset("theme.js"), "/assets/lines.svg", "/fonts/figtree.woff2", "/favicon.svg", "/icon-192.png"];
const START = ["/offline", "/", "/services/currency-exchange", "/services/motor-insurance", "/contacts", "/faq"];
const MAX = 60;

const plain = (url) => url.origin + url.pathname; // Leaves out campaign names, so a page is kept once.
const trim = async () => {
  const c = await caches.open(PAGES), extra = (await c.keys()).filter((k) => !START.includes(new URL(k.url).pathname));
  for (const k of extra.slice(0, -MAX)) await c.delete(k);
};
const keep = async (name, key, res) => { await (await caches.open(name)).put(key, res); if (name === PAGES) await trim(); };

self.addEventListener("install", (e) => e.waitUntil((async () => {
  await (await caches.open(FILES)).addAll(CORE);
  const pages = await caches.open(PAGES);
  await pages.add("/offline");
  await Promise.allSettled(START.slice(1).map((p) => pages.add(p)));
  await self.skipWaiting();
})()));

self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== PAGES && k !== FILES) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || /^\/(admin|unsubscribe|search|api\/search)(\/|$)/.test(url.pathname)) return;

  if (req.mode === "navigate" || url.pathname === "/api/rates") {
    // Newest first. The kept copy is used only when the network fails.
    e.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok && !res.redirected && !url.searchParams.has("sent")) e.waitUntil(keep(PAGES, plain(url), res.clone()));
        return res;
      } catch (err) {
        const pages = await caches.open(PAGES);
        const hit = (await pages.match(plain(url))) ?? (req.mode === "navigate" ? await pages.match("/offline") : undefined);
        if (hit) return hit;
        throw err;
      }
    })());
    return;
  }
  if (/^\/(assets|fonts|media)\/|\.(png|svg|ico)$/.test(url.pathname)) {
    e.respondWith((async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && res.status === 200) e.waitUntil(keep(FILES, req, res.clone()));
      return res;
    })());
  }
});

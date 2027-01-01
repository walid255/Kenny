// Starts the site with an empty database, then checks it the way a visitor, a search engine and an editor would.
// Run with "npm run test:site". ONLY="audit, dark|https" runs just the checks whose names match. Needs Playwright with Chromium.
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const axe = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const PORT = 8799, BASE = `http://localhost:${PORT}`, KEY = "test-setup-key", shots = process.env.SHOTS;

let bankPage = `<table><tr><td>1</td><td>USD</td><td>2,700.00</td><td>2,727.00</td><td>2,713.50</td><td>04-Jan-27</td></tr><tr><td>2</td><td>EUR</td><td>2,900.00</td><td>2,929.00</td><td>2,914.50</td><td>04-Jan-27</td></tr></table>`;
const bank = createServer((_q, r) => r.end(bankPage)).listen(0);
const state = mkdtempSync(join(tmpdir(), "site-check-"));
const server = spawn("npx", ["wrangler", "dev", "--port", String(PORT), "--persist-to", state, "--var", `SETUP_KEY:${KEY}`, `RATES_URL:http://127.0.0.1:${bank.address().port}/`], { stdio: ["ignore", "pipe", "pipe"], detached: true });
let log = ""; server.stdout.on("data", (d) => (log += d)); server.stderr.on("data", (d) => (log += d));
const stop = () => { try { process.kill(-server.pid); } catch { /* Already gone. */ } bank.close(); rmSync(state, { recursive: true, force: true }); };

const failures = [];
const only = process.env.ONLY && new RegExp(process.env.ONLY);
const check = async (name, fn) => { if (only && !only.test(name)) return; try { await fn(); console.log(`ok    ${name}`); } catch (e) { failures.push(name); console.log(`FAIL  ${name}\n      ${String(e.message).split("\n").slice(0, 12).join("\n      ")}`); } };

const browser = await chromium.launch({ args: ["--no-proxy-server"] });
try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(BASE)).ok) break; } catch { /* Not up yet. */ }
    if (i > 60) throw new Error(`The site did not start.\n${log}`);
    await new Promise((r) => setTimeout(r, 500));
  }
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: BASE });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`${page.url()} ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !/status of 4(04|22|01|29)/.test(m.text()) && errors.push(`${page.url()} ${m.text()}`));

  /* Every page */
  const seen = new Map(), queue = ["/"], anchors = [], titles = new Map(), descriptions = new Map();
  while (queue.length) {
    const path = queue.shift();
    if (seen.has(path)) continue;
    const res = await page.goto(BASE + path);
    seen.set(path, res.status());
    if (!res.headers()["content-type"]?.includes("html")) continue;
    const info = await page.evaluate(() => ({
      links: [...document.querySelectorAll("a[href]")].map((a) => a.href), ids: [...document.querySelectorAll("[id]")].map((e) => e.id),
      h1: document.querySelectorAll("h1").length, heads: [...document.querySelectorAll("main :is(h1,h2,h3,h4)")].map((h) => +h.tagName[1]),
      title: document.title, desc: document.querySelector('meta[name="description"]')?.content, canon: document.querySelector('link[rel="canonical"]')?.href,
      og: document.querySelector('meta[property="og:image"]')?.content, noAlt: [...document.images].filter((i) => !i.alt).length,
      ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent), text: document.documentElement.outerHTML, noindex: !!document.querySelector('meta[name="robots"]'),
    }));
    seen.set(path, { status: res.status(), ...info });
    for (const l of info.links) { const u = new URL(l); if (u.origin !== BASE) continue; if (u.hash) anchors.push([path, u.pathname, u.hash.slice(1)]); queue.push(u.pathname + u.search); }
  }
  const pages = [...seen].filter(([, v]) => v.ids);
  console.log(`      ${pages.length} addresses visited`);
  await check("no broken links", () => assert.deepEqual([...seen].filter(([, v]) => (v.status ?? v) >= 400).map(([p]) => p), []));
  await check("links to a part of a page land on it", () => assert.deepEqual(anchors.filter(([, p, id]) => !(seen.get(p) ?? pages.find(([k]) => k.split("?")[0] === p)?.[1])?.ids.includes(id)), []));
  await check("one h1 on every page, and no skipped heading levels", () => { for (const [p, v] of pages) { assert.equal(v.h1, 1, p); v.heads.forEach((h, i) => assert.ok(i === 0 ? h === 1 : h <= v.heads[i - 1] + 1, `${p}: h${v.heads[i - 1]} to h${h}`)); } });
  await check("unique titles and descriptions", () => { for (const [p, v] of pages.filter(([p]) => !p.includes("?"))) { assert.ok(!titles.has(v.title), `${p} repeats ${titles.get(v.title)}`); titles.set(v.title, p); assert.ok(v.desc && !descriptions.has(v.desc), p); descriptions.set(v.desc, p); } });
  await check("canonical addresses have no query", () => { for (const [p, v] of pages) assert.equal(v.canon, BASE + (p.split("?")[0]), p); });
  await check("every picture has a description", () => assert.ok(pages.every(([, v]) => v.noAlt === 0)));
  await check("share pictures exist", async () => { for (const og of new Set(pages.map(([, v]) => v.og))) { const r = await fetch(og); assert.ok(r.ok && r.headers.get("content-type").startsWith("image/"), og); } });
  await check("structured data is valid JSON and covers each business", () => { const all = pages.flatMap(([, v]) => v.ld.flatMap((t) => JSON.parse(t)["@graph"])); const types = all.map((x) => x["@type"]); for (const t of ["InsuranceAgency", "FinancialService", "FAQPage", "Article", "BreadcrumbList", "WebSite", "Service"]) assert.ok(types.includes(t), t); assert.deepEqual([...new Set(all.filter((x) => ["InsuranceAgency", "FinancialService"].includes(x["@type"])).map((x) => x.name))].sort(), ["GAMBINO Bureau de Change", "Kenny Lian Insurance", "ZENA Bureau de Change"]); });
  await check("no long dashes, placeholders, React or Vite marks", () => { for (const [p, v] of pages) assert.ok(!/[\u2013\u2014]|lorem ipsum|placeholder=|\bvite\b|data-react/i.test(v.text), p); });
  await check("sitemap lists real, indexable pages", async () => { const xml = await (await fetch(`${BASE}/sitemap.xml`)).text(); const locs = [...xml.matchAll(/<loc>([^<]+)/g)].map((m) => m[1]); assert.equal(locs.length, 13); for (const l of locs) { const v = seen.get(new URL(l).pathname); assert.ok(v && !v.noindex && v.canon === l, l); } });
  await check("robots.txt points to the sitemap and hides the admin", async () => { const t = await (await fetch(`${BASE}/robots.txt`)).text(); assert.match(t, /Disallow: \/admin/); assert.match(t, /Sitemap: http/); });
  await check("unknown addresses give the 404 page, old ones move", async () => { const r = await fetch(`${BASE}/no-such-page`); assert.equal(r.status, 404); assert.match(await r.text(), /There is no page at this address/); for (const [a, b] of [["/contact", "/contacts"], ["/FAQ/", "/faq"], ["/rates", "/services/currency-exchange"]]) { const m = await fetch(BASE + a, { redirect: "manual" }); assert.equal(m.status, 301); assert.equal(new URL(m.headers.get("location"), BASE).pathname, b); } });
  await check("plain http moves to https on a real domain", async () => {
    // The local server hides the real scheme, so this asks the Worker code directly.
    const out = join(state, "worker.mjs");
    await require("esbuild").build({ entryPoints: [new URL("../src/index.tsx", import.meta.url).pathname], bundle: true, format: "esm", outfile: out, jsx: "automatic", jsxImportSource: "hono/jsx", logLevel: "error" });
    const r = await (await import(out)).default.fetch(new Request("http://kenny.example/faq?a=1"), {}, {});
    assert.equal(r.status, 301); assert.equal(r.headers.get("location"), "https://kenny.example/faq?a=1");
  });
  await check("security headers", async () => { const h = (await fetch(BASE)).headers; assert.match(h.get("content-security-policy"), /script-src 'self'/); assert.equal(h.get("x-content-type-options"), "nosniff"); });

  /* Rates */
  await check("new Bank of Tanzania table replaces the old one", async () => {
    let t = ""; for (let i = 0; i < 20 && !t.includes("2,700.00"); i++) { t = await (await fetch(`${BASE}/services/currency-exchange`)).text(); await new Promise((r) => setTimeout(r, 250)); }
    assert.match(t, /2,700\.00/); assert.match(t, /4 January 2027/); assert.ok(!t.includes("British pound"), "a currency missing from the new table should drop off");
  });
  await check("converter works both ways", async () => {
    await page.goto(`${BASE}/services/currency-exchange`);
    assert.equal(await page.textContent("[data-answer]"), "100 USD is about 270,000 shillings");
    await page.click(".switch label >> nth=1"); await page.fill("#conv-amount", "272,700");
    assert.equal(await page.textContent("[data-answer]"), "272,700 shillings is about 100.00 USD");
    await page.fill("#conv-amount", "abc"); assert.match(await page.textContent("[data-answer]"), /Type an amount/);
  });

  /* Visitor tools */
  await check("cookie notice remembers the answer and the campaign", async () => {
    await page.goto(`${BASE}/?utm_source=poster&utm_campaign=january`); assert.ok(await page.isVisible("[data-cookie]"));
    await page.click('[data-choice="allow"]'); await page.goto(`${BASE}/contacts`); assert.ok(!(await page.isVisible("[data-cookie]")));
    assert.equal(await page.inputValue(".form [data-source]"), "poster / january");
  });
  await check("dark display stays on after a reload", async () => { await page.click("[data-theme-toggle]"); await page.reload(); assert.equal(await page.getAttribute("html", "data-theme"), "dark"); await page.click("[data-theme-toggle]"); });
  await check("skip link, back to top and copy button", async () => {
    await page.goto(`${BASE}/about-us`); await page.keyboard.press("Tab"); assert.equal(await page.evaluate(() => document.activeElement.className), "skip"); await page.keyboard.press("Enter"); assert.equal(await page.evaluate(() => document.activeElement.id), "main");
    await page.evaluate(() => scrollTo({ top: 1500, behavior: "instant" })); await page.waitForSelector("[data-to-top]:visible"); await page.click("[data-to-top]"); await page.waitForFunction(() => scrollY === 0);
    await page.click("[data-copy] >> nth=0"); await page.waitForSelector(".toast.on"); assert.match(await page.evaluate(() => navigator.clipboard.readText()), /Opposite the GSM car yard/);
  });
  await check("search finds pages, rates and Swahili words", async () => {
    await page.click("[data-open-search]"); await page.fill("#quick-q", "theft"); await page.waitForSelector("[data-results] a"); await page.keyboard.press("Escape");
    for (const [q, want] of [["bima ya gari", ""], ["dola", "US dollar"], ["GAMBINO", "GAMBINO"]]) { await page.goto(`${BASE}/search?q=${encodeURIComponent(q)}`); if (want) assert.match(await page.textContent(".post-list"), new RegExp(want)); }
    await page.goto(`${BASE}/search?q=bima`); assert.match(await page.textContent(".post-list"), /insurance/i);
    await page.goto(`${BASE}/search?q=%3Cscript%3E`); assert.match(await page.textContent("main"), /Nothing matches/);
  });
  await check("FAQ links open the answer", async () => { await page.goto(`${BASE}/faq#q9`); assert.ok(await page.evaluate(() => document.getElementById("q9").open)); await page.click("[data-open-all]"); assert.ok(await page.evaluate(() => [...document.querySelectorAll(".faqs details")].every((d) => d.open))); });
  await check("contact form explains mistakes and keeps the text", async () => {
    await page.goto(`${BASE}/`); assert.ok(!(await page.isVisible("#plate"))); await page.focus("#tab-money"); await page.keyboard.press("ArrowRight"); await page.fill("#plate", "t123abc"); await page.click(".plate-form .btn"); assert.equal(await page.inputValue("#plate"), "T 123 ABC");
    await page.fill("#msg", "I need a quote."); await page.click(".form .btn"); assert.match(await page.textContent(".form"), /Enter your name/); assert.equal(await page.inputValue("#msg"), "I need a quote.");
    await page.fill("#name", "Asha <b>Juma</b>"); await page.fill("#phone", "0712 345 678"); await page.click(".form .btn"); assert.match(await page.textContent(".sent"), /has been sent/);
  });
  await check("newsletter signup", async () => { await page.fill("#news-email", "reader@example.com"); await page.click(".news-form .btn"); assert.match(await page.textContent("h1"), /on the list/); });
  await check("forms sent from other websites are refused", async () => { const r = await fetch(`${BASE}/newsletter`, { method: "POST", headers: { origin: "https://evil.example", "content-type": "application/x-www-form-urlencoded" }, body: "email=a@example.com" }); assert.equal(r.status, 403); });

  /* Accessibility and small screens */
  const paths = ["/", "/about-us", "/services", "/services/motor-insurance", "/services/currency-exchange", "/contacts", "/faq", "/advice", "/advice/after-a-road-accident", "/privacy-policy", "/search?q=theft", "/nothing-here"];
  const audit = async (p, where) => { await p.evaluate(axe); const r = await p.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"] })); assert.deepEqual(r.violations.map((v) => `${where} ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target + " " + (n.any[0]?.message ?? "")).join(" | ")}`), []); };
  for (const colorScheme of ["light", "dark"]) await check(`accessibility audit, ${colorScheme}`, async () => { const c = await browser.newContext({ colorScheme, bypassCSP: true, reducedMotion: "reduce" }); const p = await c.newPage(); const bad = []; for (const path of paths) { await p.goto(BASE + path); try { await audit(p, path); } catch (e) { bad.push(e.message); } } await c.close(); assert.equal(bad.join("\n"), ""); });
  await check("nothing runs off the side from 320 to 1920 wide", async () => { const c = await browser.newContext(); const p = await c.newPage(); const bad = []; for (const path of paths) { await p.goto(BASE + path); for (const width of [320, 390, 768, 1024, 1920]) { await p.setViewportSize({ width, height: 800 }); if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) bad.push(`${path} ${width}`); } } await c.close(); assert.deepEqual(bad, []); });
  await check("mobile menu opens and leads somewhere", async () => { const c = await browser.newContext({ viewport: { width: 390, height: 800 } }); const p = await c.newPage(); await p.goto(BASE); assert.ok(!(await p.isVisible("#menu"))); await p.click(".menu-button"); await p.click("#menu >> text=Services"); assert.equal(new URL(p.url()).pathname, "/services"); await c.close(); });

  /* Installed app */
  await check("app can be installed", async () => {
    const m = await (await fetch(`${BASE}/site.webmanifest`)).json(); assert.equal(m.name, "BK Investment"); assert.equal(m.display, "standalone");
    for (const i of m.icons) { const r = await fetch(BASE + i.src), b = Buffer.from(await r.arrayBuffer()); assert.equal(`${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`, i.sizes, i.src); }
    const c = await browser.newContext(); const p = await c.newPage(); await p.goto(BASE); const s = await c.newCDPSession(p); assert.deepEqual((await s.send("Page.getInstallabilityErrors")).installabilityErrors.filter((e) => e.errorId !== "in-incognito"), []); await c.close();
  });
  await check("app works without internet, and keeps nothing private", async () => {
    const c = await browser.newContext(); const p = await c.newPage(); await p.goto(BASE); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(() => navigator.serviceWorker.controller);
    await p.goto(`${BASE}/about-us?utm_source=x`); await p.goto(`${BASE}/admin/login`); await p.waitForTimeout(300);
    const kept = await p.evaluate(async () => (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => r.url)))).flat()); assert.ok(kept.some((u) => u.endsWith("/about-us"))); assert.ok(!kept.some((u) => new URL(u).pathname.startsWith("/admin") || u.includes("utm_")));
    await c.setOffline(true);
    await p.goto(`${BASE}/services/currency-exchange`); assert.match(await p.textContent(".rates"), /2,700\.00/); assert.ok(await p.isVisible("[data-offline]")); assert.match(await p.textContent("[data-answer]"), /270,000/); assert.equal(await p.evaluate(() => document.fonts.check("16px Figtree")), true);
    await p.goto(`${BASE}/about-us`); assert.match(await p.textContent("h1"), /./); await p.goto(`${BASE}/terms-of-service`); assert.match(await p.textContent("h1"), /offline|internet|connect/i); await c.close();
  });

  /* Admin */
  const main = () => page.textContent("main");
  await check("admin is closed without signing in", async () => { for (const p of ["/admin", "/admin/settings", "/admin/newsletter.csv"]) assert.match((await fetch(BASE + p, { redirect: "manual" })).headers.get("location"), /\/admin\/login/); });
  await check("owner setup needs the key, and works once", async () => {
    await page.goto(`${BASE}/login`); assert.equal(new URL(page.url()).pathname, "/admin/setup");
    const fill = async (key) => { await page.fill("#setup_key", key); await page.fill("#name", "Owner"); await page.fill("#email", "owner@example.com"); await page.fill("#password", "correct horse battery"); };
    await fill("wrong"); await page.click('[data-reveal="password"]'); assert.equal(await page.getAttribute("#password", "type"), "text"); await page.click(".form .btn:not([data-reveal])"); assert.match(await main(), /setup key is wrong/);
    await fill(KEY); await page.click(".form .btn:not([data-reveal])"); assert.equal(await page.textContent("h1"), "Overview"); assert.match(await main(), /Asha <b>Juma<\/b>/);
    assert.equal(new URL((await fetch(`${BASE}/admin/setup`)).url).pathname, "/admin/login");
  });
  await check("wrong password is refused", async () => { const c = await browser.newContext(); const p = await c.newPage(); await p.goto(`${BASE}/admin/login`); await p.fill("#email", "owner@example.com"); await p.fill("#password", "not the password"); await p.click(".form > .btn"); assert.match(await p.textContent("main"), /email or password is wrong/); await c.close(); });
  await check("editing a page changes the site and its date", async () => {
    await page.goto(`${BASE}/admin/pages/about-us`); await page.fill("#title", "About the three counters"); await page.click('[data-md="preview"]'); await page.waitForSelector(".md-preview h2"); await page.click('[data-md="preview"]'); await page.click("text=Save page"); assert.match(await main(), /Saved/);
    assert.match(await (await fetch(`${BASE}/about-us`)).text(), /<h1>About the three counters/);
  });
  await check("two pages cannot share a search title", async () => { const t = await page.inputValue("#meta_title"); await page.goto(`${BASE}/admin/pages/faq`); await page.fill("#meta_title", t); await page.click("text=Save page"); assert.match(await main(), /already uses that search title/); });
  await check("a guide goes from draft to published", async () => {
    await page.goto(`${BASE}/admin/advice/new`); await page.fill("#title", "Renew before it runs out"); await page.fill("#excerpt", "Short summary."); await page.fill("#body", "## When\n\nEarly."); await page.fill("#meta_title", "Renew motor insurance early"); await page.fill("#meta_description", "Why to renew early."); await page.click("text=Save guide");
    assert.equal((await fetch(`${BASE}/advice/renew-before-it-runs-out`)).status, 404); assert.equal((await page.request.get(`${BASE}/advice/renew-before-it-runs-out?preview=1`)).status(), 200);
    await page.selectOption("#status", "published"); await page.click("text=Save guide"); assert.equal((await fetch(`${BASE}/advice/renew-before-it-runs-out`)).status, 200); assert.match(await (await fetch(`${BASE}/sitemap.xml`)).text(), /renew-before-it-runs-out/);
  });
  await check("deleting asks first", async () => {
    await page.click(".linkish.danger"); assert.match(await page.textContent(".confirm"), /Delete this guide/); await page.click("[data-no]"); assert.equal((await fetch(`${BASE}/advice/renew-before-it-runs-out`)).status, 200);
    await page.click(".linkish.danger"); await page.click("[data-yes]"); await page.waitForURL(/done=deleted/); assert.equal((await fetch(`${BASE}/advice/renew-before-it-runs-out`)).status, 404);
  });
  await check("photos are shrunk, saved and shown with their description", async () => {
    const big = await page.evaluate(async () => { const c = document.createElement("canvas"); c.width = 3000; c.height = 2000; const g = c.getContext("2d"); for (let i = 0; i < 3000; i += 10) { g.fillStyle = `hsl(${i % 360} 60% 50%)`; g.fillRect(i, 0, 10, 2000); } return c.toDataURL("image/jpeg", 0.95).split(",")[1]; });
    await page.goto(`${BASE}/admin/photos`); await page.setInputFiles("#file", { name: "x.jpg", mimeType: "image/jpeg", buffer: Buffer.from(big, "base64") }); await page.fill("#alt", "Test stripes"); await page.click("[data-photo-form] .btn"); await page.waitForURL(/done=saved/);
    const src = await page.getAttribute(".photos img", "src"); const r = await fetch(BASE + src); assert.equal(r.headers.get("content-type"), "image/webp");
    await page.goto(`${BASE}/admin/pages/home`); await page.selectOption("#photo_id", { label: "Test stripes" }); await page.click("text=Save page"); const h = await (await fetch(BASE)).text(); assert.match(h, /alt="Test stripes"/); assert.match(h, /width="1600" height="1067"/); assert.match(h, /og:image" content="[^"]*\/media\/test-stripes/);
    await page.goto(`${BASE}/admin/photos`); await page.click(".linkish.danger"); await page.click("[data-yes]"); await page.waitForURL(/done=deleted/); assert.ok(!(await (await fetch(BASE)).text()).includes("Test stripes"));
  });
  await check("counter rates show beside the Bank's", async () => {
    await page.goto(`${BASE}/admin/counter-rates`); await page.fill('[name="buy_USD"]', "2,690"); await page.fill('[name="sell_USD"]', "2600"); await page.click("text=Show these today"); assert.match(await main(), /Nothing has changed/);
    await page.fill('[name="buy_USD"]', "2690"); await page.fill('[name="sell_USD"]', "2740"); await page.click("text=Show these today"); assert.match(await main(), /are on the site/); const t = await (await fetch(`${BASE}/services/currency-exchange`)).text(); assert.match(t, /We buy today/); assert.match(t, /2,690\.00/);
  });
  await check("every short text can be changed and put back", async () => {
    await page.goto(`${BASE}/admin/text`); const groups = await page.$$eval("main .big-links a", (a) => a.map((x) => x.getAttribute("href"))); assert.ok(groups.length >= 8);
    const before = await (await fetch(BASE)).text();
    for (const g of groups) { await page.goto(BASE + g); await page.click("text=Save text"); assert.match(await main(), /Saved/, g); }
    assert.equal((await (await fetch(BASE)).text()), before, "saving without changes must change nothing");
    await page.goto(`${BASE}/admin/text/brand`); await page.fill('[name="brand.name"]', "BK <Test>"); await page.fill('[name="menu.links"]', "Start | /\nPrices | /rates"); await page.click("text=Save text");
    const t = await (await fetch(BASE)).text(); assert.match(t, /<b>BK &lt;Test&gt;<\/b>/); assert.match(t, />Prices<\/a>/); assert.equal((await (await fetch(`${BASE}/site.webmanifest`)).json()).name, "BK <Test>");
    await page.fill('[name="menu.links"]', "Bad | javascript:alert(1)"); await page.click("text=Save text"); assert.ok(await page.isVisible(".error-top")); assert.ok(!(await (await fetch(BASE)).text()).includes("javascript:"));
    await page.goto(`${BASE}/admin/text/brand`); await page.click(".linkish.danger"); await page.click("[data-yes]"); await page.waitForURL(/done=/); assert.match(await (await fetch(BASE)).text(), /<b>BK Investment<\/b>/);
  });
  await check("the logo and app icon can be replaced", async () => {
    const png = await page.evaluate(() => { const c = document.createElement("canvas"); c.width = c.height = 512; const g = c.getContext("2d"); g.fillStyle = "#a00"; g.beginPath(); g.arc(256, 256, 200, 0, 7); g.fill(); return c.toDataURL("image/png").split(",")[1]; });
    await page.goto(`${BASE}/admin/photos`); await page.setInputFiles("#file", { name: "l.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") }); await page.fill("#alt", "New logo"); await page.click("[data-photo-form] .btn"); await page.waitForURL(/done=saved/);
    await page.goto(`${BASE}/admin/settings`); await page.selectOption("#logo_id", { label: "New logo" }); await page.selectOption("#app_icon_id", { label: "New logo" }); await page.click("text=Save settings");
    assert.match(await (await fetch(BASE)).text(), /class="logo" src="\/media\/new-logo/); assert.match((await (await fetch(`${BASE}/site.webmanifest`)).json()).icons[0].src, /new-logo/);
    await page.goto(`${BASE}/admin/photos`); await page.click(".linkish.danger"); await page.click("[data-yes]"); await page.waitForURL(/done=deleted/); assert.match(await (await fetch(BASE)).text(), /<svg class="logo"/); assert.match((await (await fetch(`${BASE}/site.webmanifest`)).json()).icons[0].src, /icon-192/);
  });
  await check("settings fill in contact details everywhere", async () => {
    await page.goto(`${BASE}/admin/settings`); await page.fill("#whatsapp", "0712 000 000"); await page.fill("#phone", "0712 000 000"); await page.fill("#site_url", "https://www.example.co.tz/"); await page.fill("#google_verification", '<meta name="google-site-verification" content="abc123" />'); await page.click("text=Save settings"); assert.match(await main(), /Saved/);
    const t = await (await fetch(`${BASE}/contacts`)).text(); for (const want of ["https://wa.me/255712000000", "tel:+255712000000", 'name="google-site-verification" content="abc123"', 'rel="canonical" href="https://www.example.co.tz/contacts"', '"telephone":"+255712000000"']) assert.ok(t.includes(want), want);
  });
  await check("newsletter list downloads, and unsubscribe works", async () => { const t = await (await page.request.get(`${BASE}/admin/newsletter.csv`)).text(); assert.match(t, /reader@example\.com/); const link = t.match(/\/unsubscribe\/\w+/)[0]; await page.goto(BASE + link); await page.click("main .btn"); assert.match(await page.textContent("h1"), /unsubscribed/); });
  await check("editors cannot open settings or staff", async () => {
    await page.goto(`${BASE}/admin/staff`); await page.fill("form.panel #name", "Editor"); await page.fill("form.panel #email", "editor@example.com"); await page.fill("#password", "another good phrase"); await page.click("text=Add person >> nth=-1"); assert.match(await main(), /editor@example\.com/);
    const c = await browser.newContext(); const p = await c.newPage(); await p.goto(`${BASE}/admin/login`); await p.fill("#email", "editor@example.com"); await p.fill("#password", "another good phrase"); await p.click(".form > .btn"); assert.equal(await p.textContent("h1"), "Overview"); await p.goto(`${BASE}/admin/settings`); assert.equal(await p.textContent("h1"), "Overview"); await c.close();
  });
  await check("accessibility audit, admin", async () => { const c = await browser.newContext({ bypassCSP: true, storageState: await ctx.storageState() }); const p = await c.newPage(); const bad = []; for (const path of ["/admin", "/admin/messages", "/admin/counter-rates", "/admin/text", "/admin/text/home", "/admin/pages/home", "/admin/advice/1", "/admin/faq", "/admin/places/1", "/admin/photos", "/admin/links", "/admin/settings", "/admin/staff", "/admin/account"]) { await p.goto(BASE + path); if (shots) await p.screenshot({ path: `${shots}/adm${path.replace(/\W/g, "_")}.png`, fullPage: true }); try { await audit(p, path); } catch (e) { bad.push(e.message); } } await c.close(); assert.equal(bad.join("\n"), ""); });
  await check("a failed check keeps the last good rates", async () => { bankPage = "<h1>Down</h1>"; await page.goto(`${BASE}/admin`); await page.click("text=Check now"); assert.match(await main(), /Last check failed/); assert.match(await (await fetch(`${BASE}/services`)).text(), /2,700\.00/); });
  await check("signing out closes the admin", async () => { await page.click("text=Sign out"); await page.goto(`${BASE}/admin`); assert.equal(new URL(page.url()).pathname, "/admin/login"); });
  await check("no script errors on any page", () => assert.deepEqual(errors, []));
} finally { await browser.close(); stop(); }
console.log(failures.length ? `\n${failures.length} failed: ${failures.join("; ")}` : "\nAll checks passed.");
process.exit(failures.length ? 1 : 0);

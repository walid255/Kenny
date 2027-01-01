import { Hono, type Context } from "hono";
import type { Env, Faq, Media, Site } from "./types.ts";
import { ensureSchema, getFaqs, getLocations, getMedia, getPage, getPages, getPost, getPosts, getRates, getSettings } from "./db.ts";
import { refreshRates } from "./rates.ts";
import { clientKey, currentUser, withinLimit } from "./auth.ts";
import { escapeHtml, isEmail, randomId, tidyPlate } from "./util.ts";
import { makeTexts } from "./texts.ts";
import { search } from "./search.ts";
import { admin } from "./admin.tsx";
import * as V from "./views/public.tsx";

type App = { Bindings: Env; Variables: { site: Site } };
const app = new Hono<App>();

const SECURITY = {
  "Content-Security-Policy":
    "default-src 'self'; img-src 'self' data: blob:; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), geolocation=(), microphone=(), payment=()",
  "Cross-Origin-Opener-Policy": "same-origin",
};
const isLocal = (host: string) => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(host);

/** Old, short or misspelt addresses that should still arrive somewhere useful. */
const MOVED: Record<string, string> = {
  "/home": "/", "/index.html": "/", "/about": "/about-us", "/contact": "/contacts", "/contact-us": "/contacts", "/faqs": "/faq",
  "/service": "/services", "/insurance": "/services/motor-insurance", "/motor-insurance": "/services/motor-insurance",
  "/bureau-de-change": "/services/currency-exchange", "/exchange-rates": "/services/currency-exchange", "/rates": "/services/currency-exchange",
  "/currency-exchange": "/services/currency-exchange", "/privacy": "/privacy-policy", "/terms": "/terms-of-service",
  "/blog": "/advice", "/news": "/advice", "/login": "/admin/login",
};

app.use("*", async (c, next) => {
  const url = new URL(c.req.url);
  if (url.protocol === "http:" && !isLocal(url.hostname)) {
    url.protocol = "https:";
    return c.redirect(url.toString(), 301);
  }
  if (c.req.method === "GET") {
    // One address per page: lower case, and no slash at the end.
    const clean = url.pathname.startsWith("/media/") ? url.pathname : url.pathname.toLowerCase().replace(/\/+$/, "").replace(/^\/{2,}/, "/") || "/";
    const target = MOVED[clean] ?? clean;
    if (target !== url.pathname) return c.redirect(target + url.search, 301);
  } else if (c.req.method === "POST") {
    // Forms are accepted only from this site's own pages.
    const origin = c.req.header("origin");
    if (!origin || origin !== url.origin) return c.text("This form was sent from another website, so it was not accepted.", 403);
  } else if (c.req.method !== "HEAD") {
    return c.text("Method not allowed", 405);
  }
  await ensureSchema(c.env.DB);
  await next();
  for (const [k, v] of Object.entries(SECURITY)) c.res.headers.set(k, v);
  if (url.protocol === "https:") c.res.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  if (!c.res.headers.has("Cache-Control")) c.res.headers.set("Cache-Control", "private, no-cache");
});

async function loadSite(c: Context<App>): Promise<Site> {
  const url = new URL(c.req.url);
  const [settings, faqs, media] = await Promise.all([getSettings(c.env.DB), getFaqs(c.env.DB), getMedia(c.env.DB)]);
  const own = settings.site_url?.replace(/\/+$/, "");
  const pick = (cat: string, n: number): Faq[] => faqs.filter((f) => f.category === cat).slice(0, n);
  return {
    settings, t: makeTexts(settings), base: own || url.origin, path: url.pathname, version: (c.env.VERSION?.id ?? "dev").slice(0, 8),
    // The workers.dev test address stays out of search results.
    noindex: url.hostname.endsWith(".workers.dev"),
    helpFaqs: [...pick("insurance", 2), ...pick("exchange", 2), ...pick("visit", 1)],
    media: new Map<string, Media>(media.map((m) => [m.id, m])),
  };
}

/** Runs a page handler with the shared site data and the editable text for that page. */
const page = (slug: string, render: (c: Context<App>, site: Site, p: NonNullable<Awaited<ReturnType<typeof getPage>>>) => Promise<any>) =>
  async (c: Context<App>) => {
    const [site, p] = await Promise.all([loadSite(c), getPage(c.env.DB, slug)]);
    return p ? c.html(await render(c, site, p)) : c.html(<V.NotFoundPage site={site} />, 404);
  };

app.get("/", page("home", async (c, site, p) => {
  const [view, locations, posts] = await Promise.all([getRates(c.env, c.executionCtx), getLocations(c.env.DB), getPosts(c.env.DB)]);
  return <V.HomePage site={site} page={p} view={view} locations={locations} posts={posts} />;
}));
app.get("/about-us", page("about-us", async (c, site, p) => <V.AboutPage site={site} page={p} locations={await getLocations(c.env.DB)} />));
app.get("/services", page("services", async (c, site, p) => <V.ServicesPage site={site} page={p} view={await getRates(c.env, c.executionCtx)} />));
app.get("/services/motor-insurance", page("motor-insurance", async (c, site, p) => {
  const [faqs, locations] = await Promise.all([getFaqs(c.env.DB), getLocations(c.env.DB)]);
  return <V.MotorPage site={site} page={p} faqs={faqs} locations={locations} />;
}));
app.get("/services/currency-exchange", page("currency-exchange", async (c, site, p) => {
  const [view, locations] = await Promise.all([getRates(c.env, c.executionCtx), getLocations(c.env.DB)]);
  return <V.ExchangePage site={site} page={p} view={view} locations={locations} />;
}));
app.get("/faq", page("faq", async (c, site, p) => <V.FaqPage site={site} page={p} faqs={await getFaqs(c.env.DB)} />));
app.get("/advice", page("advice", async (c, site, p) => <V.AdvicePage site={site} page={p} posts={await getPosts(c.env.DB)} />));
app.get("/advice/:slug", async (c) => {
  const slug = c.req.param("slug");
  const [site, posts] = await Promise.all([loadSite(c), getPosts(c.env.DB)]);
  let post = await getPost(c.env.DB, slug);
  let preview = false;
  if (!post && c.req.query("preview") && (await currentUser(c))) {
    post = await c.env.DB.prepare("SELECT * FROM posts WHERE slug = ?").bind(slug).first();
    preview = true;
  }
  if (!post) return c.html(<V.NotFoundPage site={site} />, 404);
  return c.html(<V.PostPage site={site} post={post} preview={preview} others={posts.filter((x) => x.slug !== slug).slice(0, 2)} />);
});
app.get("/privacy-policy", page("privacy-policy", async (_c, site, p) => <V.TextPage site={site} page={p} name="Privacy policy" />));
app.get("/terms-of-service", page("terms-of-service", async (_c, site, p) => <V.TextPage site={site} page={p} name="Terms of service" />));

/* Contact form */

const topicOf = (v: unknown) => (typeof v === "string" && (V.TOPIC_KEYS as readonly string[]).includes(v) ? v : "other");

app.get("/contacts", page("contacts", async (c, site, p) => (
  <V.ContactPage site={site} page={p} locations={await getLocations(c.env.DB)} errors={{}} sent={c.req.query("sent") === "1"}
    values={{ topic: c.req.query("topic") ? topicOf(c.req.query("topic")) : "insurance", plate: tidyPlate(c.req.query("plate") ?? "") }} />
)));

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim().slice(0, max) : "");

app.post("/contacts", async (c) => {
  const f = await c.req.parseBody();
  const v = {
    topic: topicOf(f.topic), name: text(f.name, 100), phone: text(f.phone, 30), email: text(f.email, 254),
    plate: tidyPlate(text(f.plate, 20)), message: text(f.message, 3000), source: text(f.source, 200),
  };
  if (text(f.website, 10)) return c.redirect("/contacts?sent=1#message", 303); // Only bots fill the hidden field.
  const errors: Record<string, string> = {};
  if (!v.name) errors.name = "Enter your name.";
  if (!v.phone && !v.email) errors.phone = "Enter a phone number or an email so that we can answer.";
  else if (v.phone && !/^\+?[\d\s()-]{9,}$/.test(v.phone)) errors.phone = "Enter a full phone number, such as 0712 345 678.";
  if (v.email && !isEmail(v.email)) errors.email = "Enter an email address like name@example.com.";
  if (!v.message) errors.message = "Write your message.";
  if (!Object.keys(errors).length && !(await withinLimit(c.env.DB, `contact:${await clientKey(c)}`, 6, 60)))
    errors.form = "You have sent several messages in the last hour. Wait a while, or come to the counter.";
  if (Object.keys(errors).length) {
    const [site, p, locations] = await Promise.all([loadSite(c), getPage(c.env.DB, "contacts"), getLocations(c.env.DB)]);
    return c.html(<V.ContactPage site={site} page={p!} locations={locations} values={v} errors={errors} sent={false} />, 422);
  }
  await c.env.DB.prepare("INSERT INTO enquiries (topic,name,phone,email,plate,message,source,created_at) VALUES (?,?,?,?,?,?,?,?)")
    .bind(v.topic, v.name, v.phone, v.email, v.plate, v.message, v.source, new Date().toISOString()).run();
  return c.redirect("/contacts?sent=1#message", 303);
});

/* Newsletter */

app.post("/newsletter", async (c) => {
  const f = await c.req.parseBody();
  const email = text(f.email, 254).toLowerCase();
  const site = await loadSite(c);
  const done = (title: string, body: string, status: 200 | 422 | 429 = 200) =>
    c.html(<V.MessagePage site={site} title={title} text={body} topic="Newsletter"><p><a class="btn" href="/advice">Read our advice</a></p></V.MessagePage>, status);
  const thanks = () => done(site.t("news.done_title"), site.t("news.done_text"));
  if (text(f.website, 10)) return thanks();
  if (!isEmail(email)) return done("That email address does not look right", "Go back and check it. It should look like name@example.com.", 422);
  if (!(await withinLimit(c.env.DB, `news:${await clientKey(c)}`, 5, 60))) return done("Please wait a little", "There have been several signups from your network in the last hour. Try again later.", 429);
  await c.env.DB.prepare(
    `INSERT INTO subscribers (email, token, source, created_at) VALUES (?,?,?,?)
     ON CONFLICT(email) DO UPDATE SET unsubscribed_at = NULL`,
  ).bind(email, randomId(16), text(f.source, 200), new Date().toISOString()).run();
  return thanks();
});

app.get("/unsubscribe/:token", async (c) => {
  const site = await loadSite(c);
  const row = await c.env.DB.prepare("SELECT email, unsubscribed_at FROM subscribers WHERE token = ?").bind(c.req.param("token")).first<{ email: string; unsubscribed_at: string | null }>();
  if (!row || row.unsubscribed_at) return c.html(<V.MessagePage site={site} topic="Unsubscribe" title="You are not on the list" text="This address does not receive our newsletter, so there is nothing more to do." />);
  return c.html(
    <V.MessagePage site={site} topic="Unsubscribe" title="Stop the newsletter?" text={`We will no longer send it to ${row.email}.`}>
      <form method="post"><button class="btn">Unsubscribe</button></form>
    </V.MessagePage>);
});
app.post("/unsubscribe/:token", async (c) => {
  await c.env.DB.prepare("UPDATE subscribers SET unsubscribed_at = ? WHERE token = ? AND unsubscribed_at IS NULL").bind(new Date().toISOString(), c.req.param("token")).run();
  return c.html(<V.MessagePage site={await loadSite(c)} topic="Unsubscribe" title="You have been unsubscribed" text="You will not receive the newsletter again unless you sign up." />);
});

/* Search and live rates */

app.get("/search", async (c) => {
  const q = text(c.req.query("q"), 80);
  const [site, hits] = await Promise.all([loadSite(c), search(c.env, c.executionCtx, q)]);
  return c.html(<V.SearchPage site={site} q={q} hits={hits} />);
});
app.get("/api/search", async (c) => c.json((await search(c.env, c.executionCtx, text(c.req.query("q"), 80))).slice(0, 7)));
app.get("/api/rates", async (c) => {
  const v = await getRates(c.env, c.executionCtx);
  return c.json({ source: "Bank of Tanzania", tradeDate: v.tradeDate, checkedAt: v.checkedAt, rates: v.rates.map(({ code, buy, sell, mean }) => ({ code, buy, sell, mean })) });
});

/* Photos kept in the database */

app.get("/media/:id", async (c) => {
  const cache = (caches as unknown as { default: Cache }).default;
  const hit = await cache.match(c.req.raw.url);
  if (hit) return new Response(hit.body, hit);
  const size = c.req.query("size") === "small" ? "small" : "full";
  const row = await c.env.DB.prepare(
    "SELECT m.mime, f.data FROM media m JOIN media_files f ON f.media_id = m.id WHERE m.id = ? AND f.size IN (?, 'full') ORDER BY f.size = 'full' LIMIT 1",
  ).bind(c.req.param("id"), size).first<{ mime: string; data: number[] }>();
  if (!row) return c.notFound();
  const res = new Response(new Uint8Array(row.data), { headers: { "Content-Type": row.mime, "Cache-Control": "public, max-age=31536000, immutable" } });
  c.executionCtx.waitUntil(cache.put(c.req.raw.url, res.clone()));
  return res;
});

/* Installed app */

app.get("/site.webmanifest", async (c) => {
  const { t, settings, media } = await loadSite(c);
  const own = settings.app_icon_id ? media.get(settings.app_icon_id) : undefined;
  const icons = own
    ? [{ src: `/media/${own.id}`, sizes: `${own.width}x${own.height}`, type: own.mime, purpose: "any" }]
    : [{ src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" }, { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" }];
  return c.body(JSON.stringify({
    id: "/", name: t("brand.name"), short_name: t("brand.name").slice(0, 14).trim(), description: t("brand.description"), lang: "en",
    start_url: "/?utm_source=app", scope: "/", display: "standalone", background_color: "#06363d", theme_color: "#06363d", categories: ["finance", "business"], icons,
    shortcuts: [
      { name: t("tabs.rates"), url: "/services/currency-exchange", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: t("home.vehicle_button"), url: "/contacts?topic=insurance", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
    ],
  }), 200, { "Content-Type": "application/manifest+json" });
});
// The version is written into the file so that a new release makes every device fetch the new files.
app.get("/sw.js", (c) => {
  const v = (c.env.VERSION?.id ?? "dev").slice(0, 8);
  return c.body(`const VERSION = "${v}";\nimportScripts("/assets/worker.js?v=${v}");\n`, 200, { "Content-Type": "text/javascript; charset=utf-8" });
});
app.get("/offline", async (c) => {
  const site = await loadSite(c);
  return c.html(<V.MessagePage site={site} title={site.t("offline.title")} text={site.t("offline.text")} topic="Offline"><p><a class="btn" href="/">{site.t("tabs.home")}</a></p></V.MessagePage>);
});

/* For search engines */

app.get("/robots.txt", async (c) => {
  const site = await loadSite(c);
  return c.text(`User-agent: *\nDisallow: /admin\nDisallow: /api/\nDisallow: /search\nDisallow: /unsubscribe/\nDisallow: /offline\n\nSitemap: ${site.base}/sitemap.xml\n`);
});

app.get("/sitemap.xml", async (c) => {
  const [site, pages, posts, view] = await Promise.all([loadSite(c), getPages(c.env.DB), getPosts(c.env.DB), getRates(c.env, c.executionCtx)]);
  const path = (slug: string) => (slug === "home" ? "/" : ["motor-insurance", "currency-exchange"].includes(slug) ? `/services/${slug}` : `/${slug}`);
  const entries = [
    ...pages.map((p) => ({ loc: path(p.slug), mod: p.slug === "currency-exchange" && view.checkedAt > p.updated_at ? view.checkedAt : p.updated_at })),
    ...posts.map((p) => ({ loc: `/advice/${p.slug}`, mod: p.updated_at })),
  ];
  return c.body(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries
      .map((e) => `  <url><loc>${escapeHtml(site.base + e.loc)}</loc><lastmod>${e.mod.slice(0, 10)}</lastmod></url>`).join("\n")}\n</urlset>\n`,
    200, { "Content-Type": "application/xml; charset=utf-8" });
});

app.route("/admin", admin);

app.notFound(async (c) => c.html(<V.NotFoundPage site={await loadSite(c as Context<App>)} />, 404));
app.onError((err, c) => {
  console.error(err);
  return c.html(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Something went wrong</title><link rel="stylesheet" href="/assets/site.css"><main class="wrap page-top message"><h1>This page could not be loaded</h1><p class="lead">The fault is on our side. Wait a minute and load the page again.</p><p><a class="btn" href="/">Home page</a></p></main></html>`, 500);
});

export default {
  fetch: app.fetch,
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(ensureSchema(env.DB).then(() => refreshRates(env)));
  },
} satisfies ExportedHandler<Env>;

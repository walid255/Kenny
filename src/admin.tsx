import { Hono, type Context } from "hono";
import { raw } from "hono/html";
import type { Child } from "hono/jsx";
import type { CounterRate, Enquiry, Env, Faq, Location, Media, Page, Post, Subscriber, User } from "./types.ts";
import { clientKey, currentUser, endSession, hashPassword, passwordProblem, sameText, startSession, verifyPassword, withinLimit } from "./auth.ts";
import { getLocations, getMedia, getPages, getRates, getSettings } from "./db.ts";
import { CURRENCIES, formatRate, refreshRates } from "./rates.ts";
import { formatDate, formatDateTime, intlPhone, isEmail, localDay, markdown, randomId, sha256, slugify } from "./util.ts";
import { FAQ_KEYS } from "./views/public.tsx";
import { linkProblem, makeTexts, TEXT_GROUPS, type TextKey } from "./texts.ts";
import { Icon } from "./views/layout.tsx";

type App = { Bindings: Env; Variables: { user: User } };
type Ctx = Context<App>;
export const admin = new Hono<App>();

const MENU = [
  ["/admin", "Overview"], ["/admin/messages", "Messages"], ["/admin/counter-rates", "Counter rates"], ["/admin/pages", "Pages"], ["/admin/text", "Site text"], ["/admin/faq", "FAQ"],
  ["/admin/advice", "Advice"], ["/admin/places", "Addresses"], ["/admin/photos", "Photos"], ["/admin/newsletter", "Newsletter"], ["/admin/links", "Campaign links"],
] as const;
const OWNER_MENU = [["/admin/settings", "Settings"], ["/admin/staff", "Staff"]] as const;

const Frame = ({ title, version, children, body }: { title: string; version: string; children: Child; body?: string }) => (
  <>
    {raw("<!doctype html>")}
    <html lang="en">
      <head>
        <meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><meta name="robots" content="noindex" />
        <title>{title} | Site admin</title>
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <script src={`/assets/theme.js?v=${version}`}></script>
        <link rel="stylesheet" href={`/assets/site.css?v=${version}`} /><link rel="stylesheet" href={`/assets/admin.css?v=${version}`} />
        <script src={`/assets/site.js?v=${version}`} defer></script><script src={`/assets/admin.js?v=${version}`} defer></script>
      </head>
      <body class={body}>{children}<p class="toast" role="status" data-toast></p></body>
    </html>
  </>
);

const ver = (c: Ctx) => (c.env.VERSION?.id ?? "dev").slice(0, 8);

const SAVED: Record<string, string> = { saved: "Saved", deleted: "Deleted", sent: "Done", rates: "Rates checked" };

function show(c: Ctx, title: string, children: Child, error?: string, status: 200 | 422 = 200) {
  const user = c.get("user");
  const path = new URL(c.req.url).pathname;
  const done = SAVED[c.req.query("done") ?? ""];
  return c.html(
    <Frame title={title} version={ver(c)} body="admin">
      <a class="skip" href="#main">Skip to content</a>
      <header class="a-top"><a href="/admin"><b>Site admin</b></a>
        <div><a href="/" target="_blank">View site</a><button class="tool" type="button" data-theme-toggle aria-label="Use dark display" hidden><Icon name="moon" /><Icon name="sun" /></button>
          <form method="post" action="/admin/logout"><button class="linkish">Sign out</button></form></div></header>
      <div class="a-body">
        <nav aria-label="Admin" class="a-nav"><ul>
          {[...MENU, ...(user.role === "owner" ? OWNER_MENU : []), ["/admin/account", "My account"] as const].map(([href, label]) => (
            <li><a href={href} aria-current={href === path || (href !== "/admin" && path.startsWith(`${href}/`)) ? "page" : undefined}>{label}</a></li>))}
        </ul></nav>
        <main id="main" tabindex={-1}><h1>{title}</h1>
          {done && <p class="note good" role="status">{done}.</p>}
          {error && <p class="error-top" role="alert">{error}</p>}
          {children}</main>
      </div>
      <dialog data-confirm-box aria-labelledby="cf-h" class="confirm"><h2 id="cf-h"></h2><p></p><div class="row"><button type="button" class="btn btn-danger" data-yes></button><button type="button" class="btn btn-plain" data-no>Cancel</button></div></dialog>
    </Frame>, status);
}

/* Small form parts */

const T = (p: { name: string; label: string; value?: string | number | null; hint?: string; type?: string; max?: number; required?: boolean; count?: number; list?: string }) => (
  <div class="field"><label for={p.name}>{p.label}</label>{p.hint && <p class="small" id={`${p.name}-h`}>{p.hint}</p>}
    <input id={p.name} name={p.name} type={p.type ?? "text"} value={p.value == null ? "" : String(p.value)} maxlength={p.max ?? 300} required={p.required} data-count={p.count} aria-describedby={p.hint ? `${p.name}-h` : undefined} /></div>
);
const A = (p: { name: string; label: string; value?: string; rows?: number; hint?: string; required?: boolean; md?: boolean; count?: number; max?: number }) => (
  <div class="field"><label for={p.name}>{p.label}</label>{p.hint && <p class="small" id={`${p.name}-h`}>{p.hint}</p>}
    {p.md && <div class="md-bar" data-md-for={p.name} hidden>
      <button type="button" data-md="h2">Heading</button><button type="button" data-md="bold">Bold</button><button type="button" data-md="list">List</button><button type="button" data-md="steps">Steps</button><button type="button" data-md="link">Link</button><button type="button" data-md="preview">Preview</button></div>}
    <textarea id={p.name} name={p.name} rows={p.rows ?? 4} required={p.required} maxlength={p.max ?? 40000} data-count={p.count} aria-describedby={p.hint ? `${p.name}-h` : undefined}>{p.value ?? ""}</textarea>
    {p.md && <div class="prose md-preview" data-preview-for={p.name} hidden></div>}</div>
);
const PhotoPick = ({ media, value }: { media: Media[]; value: string | null | undefined }) => (
  <div class="field"><label for="photo_id">Photo</label><p class="small">{media.length ? "Shown on the page and when the link is shared. Legal pages, the FAQ, contacts and advice list use it only when shared." : <>Add one under <a href="/admin/photos">Photos</a> first.</>}</p>
    <select id="photo_id" name="photo_id"><option value="">No photo</option>{media.map((m) => <option value={m.id} selected={m.id === value}>{m.alt}</option>)}</select></div>
);
const Secret = ({ name, label, auto, hint }: { name: string; label: string; auto: string; hint?: string }) => (
  <div class="field"><label for={name}>{label}</label>{hint && <p class="small" id={`${name}-h`}>{hint}</p>}
    <div class="joined secret"><input id={name} name={name} type="password" autocomplete={auto} required maxlength={200} aria-describedby={hint ? `${name}-h` : undefined} />
      <button type="button" class="btn btn-plain" data-reveal={name} aria-pressed="false" hidden><Icon name="eye" /><span>Show</span></button></div></div>
);
const Delete = ({ action, what, label = "Delete" }: { action: string; what: string; label?: string }) => (
  <form method="post" action={action} data-confirm={`Delete ${what}?`} data-confirm-text="This cannot be undone." data-confirm-yes={label}><button class="linkish danger">{label}</button></form>
);

const str = (v: unknown, max = 300) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim().slice(0, max) : "");
const now = () => new Date().toISOString();
const id = (c: Ctx) => Number(c.req.param("id")) || 0;
const rows = async <X,>(q: D1PreparedStatement) => (await q.all<X>()).results;

/* Signing in */

const Door = ({ c, title, children, error }: { c: Ctx; title: string; children: Child; error?: string }) => (
  <Frame title={title} version={ver(c)} body="door"><main id="main"><h1>{title}</h1>{error && <p class="error-top" role="alert">{error}</p>}{children}<p><a href="/">Back to the website</a></p></main></Frame>
);
const hasUsers = async (c: Ctx) => !!(await c.env.DB.prepare("SELECT 1 FROM users LIMIT 1").first());

const loginForm = (c: Ctx, email = "", error?: string, status: 200 | 401 | 429 = 200) => c.html(
  <Door c={c} title="Sign in" error={error}>
    <form method="post" action="/admin/login" class="form"><T name="email" label="Email" type="email" value={email} required /><Secret name="password" label="Password" auto="current-password" /><button class="btn">Sign in</button></form>
    <p class="small">Forgot your password? Ask the owner to set a new one under Staff.</p>
  </Door>, status);

admin.get("/login", async (c) => {
  if (await currentUser(c)) return c.redirect("/admin");
  return (await hasUsers(c)) ? loginForm(c) : c.redirect("/admin/setup");
});
admin.post("/login", async (c) => {
  const f = await c.req.parseBody();
  const email = str(f.email, 254).toLowerCase();
  const allowed = (await withinLimit(c.env.DB, `login:${await clientKey(c)}`, 10, 15)) && (await withinLimit(c.env.DB, `login:${(await sha256(email)).slice(0, 24)}`, 20, 15));
  if (!allowed) return loginForm(c, email, "Too many attempts. Wait 15 minutes and try again.", 429);
  const user = await c.env.DB.prepare("SELECT id, pass_hash FROM users WHERE email = ?").bind(email).first<{ id: number; pass_hash: string }>();
  const ok = await verifyPassword(typeof f.password === "string" ? f.password.slice(0, 200) : "", user?.pass_hash);
  if (!user || !ok) return loginForm(c, email, "The email or password is wrong.", 401);
  await startSession(c, user.id);
  return c.redirect("/admin", 303);
});
admin.post("/logout", async (c) => { await endSession(c); return c.redirect("/admin/login", 303); });

const setupForm = (c: Ctx, v: { name?: string; email?: string } = {}, error?: string, status: 200 | 422 = 200) => c.html(
  <Door c={c} title="Create the owner account" error={error}>
    {c.env.SETUP_KEY ? (
      <form method="post" action="/admin/setup" class="form">
        <Secret name="setup_key" label="Setup key" auto="off" hint="The SETUP_KEY secret you added to this Worker in Cloudflare." />
        <T name="name" label="Your name" value={v.name} required max={100} /><T name="email" label="Email" type="email" value={v.email} required />
        <Secret name="password" label="Choose a password" auto="new-password" hint="At least 10 characters." /><button class="btn">Create account</button>
      </form>
    ) : <p>Before you can create the owner account, add a secret named <code>SETUP_KEY</code> to this Worker. In Cloudflare, open the Worker, then Settings, then Variables and Secrets. Choose any long phrase, then reload this page.</p>}
  </Door>, status);

admin.get("/setup", async (c) => ((await hasUsers(c)) ? c.redirect("/admin/login") : setupForm(c)));
admin.post("/setup", async (c) => {
  if (await hasUsers(c)) return c.redirect("/admin/login", 303);
  const f = await c.req.parseBody();
  const v = { name: str(f.name, 100), email: str(f.email, 254).toLowerCase() };
  const password = typeof f.password === "string" ? f.password : "";
  if (!(await withinLimit(c.env.DB, `setup:${await clientKey(c)}`, 10, 15))) return setupForm(c, v, "Too many attempts. Wait 15 minutes and try again.", 422);
  if (!c.env.SETUP_KEY || !sameText(await sha256(str(f.setup_key, 500)), await sha256(c.env.SETUP_KEY.trim()))) return setupForm(c, v, "The setup key is wrong.", 422);
  const problem = !v.name ? "Enter your name." : !isEmail(v.email) ? "Enter a valid email address." : passwordProblem(password);
  if (problem) return setupForm(c, v, problem, 422);
  const made = await c.env.DB.prepare("INSERT INTO users (email,name,pass_hash,role,created_at) SELECT ?,?,?,'owner',? WHERE NOT EXISTS (SELECT 1 FROM users) RETURNING id")
    .bind(v.email, v.name, await hashPassword(password), now()).first<{ id: number }>();
  if (made) await startSession(c, made.id);
  return c.redirect("/admin", 303);
});

/* Everything below needs a signed-in user */

admin.use("*", async (c, next) => {
  const user = await currentUser(c);
  if (!user) return c.redirect("/admin/login", c.req.method === "POST" ? 303 : 302);
  c.set("user", user);
  c.header("Cache-Control", "no-store");
  const path = new URL(c.req.url).pathname;
  if (user.role !== "owner" && OWNER_MENU.some(([p]) => path === p || path.startsWith(`${p}/`))) return c.redirect("/admin", 303);
  await next();
});

const topicName = (t: ReturnType<typeof makeTexts>) => (k: string) => t(`contact.topic_${k}` as TextKey) || k;

admin.get("/", async (c) => {
  const [s, fresh, subs, view] = await Promise.all([
    getSettings(c.env.DB), rows<Enquiry>(c.env.DB.prepare("SELECT * FROM enquiries WHERE status = 'new' ORDER BY id DESC LIMIT 5")),
    c.env.DB.prepare("SELECT COUNT(*) AS n FROM subscribers WHERE unsubscribed_at IS NULL").first<{ n: number }>(), getRates(c.env, c.executionCtx),
  ]);
  const topics = topicName(makeTexts(s));
  const check = s._rates_check ? (JSON.parse(s._rates_check) as { at: string; ok: boolean; message: string }) : null;
  const missing = [["phone", "phone number"], ["whatsapp", "WhatsApp number"], ["email", "email address"], ["site_url", "website address (your domain)"], ["google_verification", "Google Search Console code"]].filter(([k]) => !s[k]);
  return show(c, "Overview", <>
    {missing.length > 0 && c.get("user").role === "owner" && <section class="panel"><h2>Still to fill in</h2><ul>{missing.map(([, label]) => <li>{label[0].toUpperCase() + label.slice(1)}</li>)}</ul><p>The site hides these until you add them. <a href="/admin/settings">Open settings</a></p></section>}
    <section class="panel"><h2>New messages</h2>{fresh.length ? <ul class="plain">{fresh.map((m) => <li><a href={`/admin/messages#m${m.id}`}>{m.name}: {topics(m.topic)}</a> <span class="small">{formatDateTime(m.created_at)}</span></li>)}</ul> : <p>No new messages.</p>}</section>
    <section class="panel"><h2>Bank of Tanzania rates</h2><p>Showing the table dated {view.tradeDate ? formatDate(view.tradeDate) : "(none)"}.</p>
      {check && <p class={check.ok ? "note good" : "note bad"}>{check.ok ? "Last check worked" : "Last check failed"} on {formatDateTime(check.at)}. {check.message}.</p>}
      <form method="post" action="/admin/rates-check"><button class="btn btn-plain">Check now</button></form></section>
    <section class="panel"><h2>Newsletter</h2><p>{subs!.n} {subs!.n === 1 ? "address" : "addresses"} on the list. <a href="/admin/newsletter">See the list</a></p></section>
  </>);
});
admin.post("/rates-check", async (c) => { await refreshRates(c.env); return c.redirect("/admin?done=rates", 303); });

/* Every short text on the site */

const texts = async (c: Ctx) => makeTexts(await getSettings(c.env.DB));
admin.get("/text", (c) => show(c, "Site text", <><p>Headings, buttons, menus, form labels and notices. Longer text is under <a href="/admin/pages">Pages</a>.</p>
  <ul class="big-links">{Object.entries(TEXT_GROUPS).map(([k, g]) => <li><a href={`/admin/text/${k}`}>{g.title}</a><span class="small">{g.about}</span></li>)}</ul></>));
const textForm = (c: Ctx, key: string, values: Record<string, string>, error?: string) => {
  const g = TEXT_GROUPS[key];
  return show(c, g.title, <><p>{g.about}</p><form method="post" class="form" data-unsaved>
    {Object.entries(g.items).map(([k, d]) => d.kind ? <A name={k} label={d.label} value={values[k]} hint={d.hint} rows={d.kind === "list" ? Math.max(3, values[k].split("\n").length + 1) : 3} max={2000} /> : <T name={k} label={d.label} value={values[k]} hint={d.hint} />)}
    <div class="row"><button class="btn">Save text</button><a href="/admin/text">All site text</a></div></form>
    <form method="post" action={`/admin/text/${key}/reset`} data-confirm="Put back the original text?" data-confirm-text="Your changes in this section will be lost." data-confirm-yes="Put back"><button class="linkish danger">Put back the original text</button></form></>, error, error ? 422 : 200);
};
admin.get("/text/:group", async (c) => {
  const key = c.req.param("group"), g = TEXT_GROUPS[key];
  if (!g) return c.redirect("/admin/text");
  const s = await getSettings(c.env.DB);
  return textForm(c, key, Object.fromEntries(Object.entries(g.items).map(([k, d]) => [k, s[`t.${k}`] ?? d.value])));
});
admin.post("/text/:group", async (c) => {
  const key = c.req.param("group"), g = TEXT_GROUPS[key];
  if (!g) return c.redirect("/admin/text", 303);
  const f = await c.req.parseBody();
  const v = Object.fromEntries(Object.keys(g.items).map((k) => [k, str(f[k], 2000)]));
  const problem = (key === "brand" && !v["brand.name"] ? "The site needs a name." : null) ?? Object.entries(g.items).map(([k, d]) => linkProblem(d, v[k])).find(Boolean);
  if (problem) return textForm(c, key, v, problem);
  await c.env.DB.batch(Object.entries(g.items).map(([k, d]) => v[k] === d.value
    ? c.env.DB.prepare("DELETE FROM settings WHERE key = ?").bind(`t.${k}`)
    : c.env.DB.prepare("INSERT INTO settings VALUES (?1,?2) ON CONFLICT(key) DO UPDATE SET value=?2").bind(`t.${k}`, v[k])));
  return c.redirect(`/admin/text/${key}?done=saved`, 303);
});
admin.post("/text/:group/reset", async (c) => {
  const g = TEXT_GROUPS[c.req.param("group")];
  if (g) await c.env.DB.batch(Object.keys(g.items).map((k) => c.env.DB.prepare("DELETE FROM settings WHERE key = ?").bind(`t.${k}`)));
  return c.redirect(`/admin/text/${c.req.param("group")}?done=saved`, 303);
});

/* Messages */

admin.get("/messages", async (c) => {
  const topics = topicName(await texts(c));
  const list = await rows<Enquiry>(c.env.DB.prepare("SELECT * FROM enquiries ORDER BY status = 'done', id DESC LIMIT 300"));
  return show(c, "Messages", list.length ? list.map((m) => (
    <article class={`panel ${m.status}`} id={`m${m.id}`}>
      <h2>{m.name}</h2><p class="small">{topics(m.topic)}. {formatDateTime(m.created_at)}.{m.source && ` Came from: ${m.source}.`}</p>
      <p>{m.phone && <><a href={`tel:+${intlPhone(m.phone)}`}>{m.phone}</a> <a href={`https://wa.me/${intlPhone(m.phone)}`} rel="noopener" target="_blank">WhatsApp</a> </>}{m.email && <a href={`mailto:${m.email}`}>{m.email}</a>}</p>
      {m.plate && <p class="plate plate-s">{m.plate}</p>}<p class="pre">{m.message}</p>
      <div class="row"><form method="post" action={`/admin/messages/${m.id}/${m.status === "new" ? "done" : "new"}`}><button class="btn btn-plain">{m.status === "new" ? "Mark as answered" : "Mark as new"}</button></form>
        <Delete action={`/admin/messages/${m.id}/delete`} what={`the message from ${m.name}`} /></div>
    </article>)) : <p>No messages yet. They appear here when someone uses the contact form.</p>);
});
admin.post("/messages/:id/:act{done|new|delete}", async (c) => {
  const act = c.req.param("act");
  await (act === "delete" ? c.env.DB.prepare("DELETE FROM enquiries WHERE id = ?").bind(id(c)) : c.env.DB.prepare("UPDATE enquiries SET status = ? WHERE id = ?").bind(act, id(c))).run();
  return c.redirect(`/admin/messages?done=${act === "delete" ? "deleted" : "saved"}`, 303);
});

/* Counter rates */

async function counterPage(c: Ctx, error?: string) {
  const [view, saved] = await Promise.all([getRates(c.env, c.executionCtx), rows<CounterRate>(c.env.DB.prepare("SELECT * FROM counter_rates"))]);
  const old = new Map(saved.map((r) => [r.code, r]));
  const live = saved.some((r) => localDay(r.updated_at) === localDay());
  return show(c, "Counter rates", <>
    <p>Your own buying and selling rates, shown beside the Bank of Tanzania's on the exchange page. They disappear at midnight, so that customers never see yesterday's price. Save them again each morning.</p>
    <p class={live ? "note good" : "note bad"}>{live ? "Today's counter rates are on the site." : "No counter rates are on the site today."}</p>
    <form method="post"><div class="table-scroll"><table class="grid"><thead><tr><th scope="col">Currency</th><th scope="col">Bank buying</th><th scope="col">Bank selling</th><th scope="col">We buy</th><th scope="col">We sell</th></tr></thead>
      <tbody>{view.rates.map((r) => <tr><th scope="row">{r.code} <span class="small">{CURRENCIES[r.code]}</span></th><td>{formatRate(r.buy)}</td><td>{formatRate(r.sell)}</td>
        <td><input name={`buy_${r.code}`} inputmode="decimal" aria-label={`${r.code}: we buy`} value={old.get(r.code)?.buy ?? ""} maxlength={12} /></td><td><input name={`sell_${r.code}`} inputmode="decimal" aria-label={`${r.code}: we sell`} value={old.get(r.code)?.sell ?? ""} maxlength={12} /></td></tr>)}</tbody></table></div>
      <div class="row"><button class="btn">Show these today</button></div></form>
    {live && <form method="post" action="/admin/counter-rates/clear" data-confirm="Take the counter rates off the site?" data-confirm-text="Customers will see only the Bank of Tanzania rates." data-confirm-yes="Take them off"><button class="linkish danger">Take them off the site</button></form>}
  </>, error, error ? 422 : 200);
}
admin.get("/counter-rates", (c) => counterPage(c));
admin.post("/counter-rates", async (c) => {
  const f = await c.req.parseBody();
  const put: D1PreparedStatement[] = [c.env.DB.prepare("DELETE FROM counter_rates")];
  for (const code of Object.keys(CURRENCIES)) {
    const [buyText, sellText] = [str(f[`buy_${code}`]), str(f[`sell_${code}`])].map((x) => x.replace(/[,\s]/g, ""));
    if (!buyText && !sellText) continue;
    const [buy, sell] = [Number(buyText), Number(sellText)];
    if (!(buy > 0) || !(sell >= buy)) return counterPage(c, `${code} was not saved. Fill in both numbers, with the selling rate at or above the buying rate. Nothing has changed.`);
    put.push(c.env.DB.prepare("INSERT INTO counter_rates VALUES (?,?,?,?)").bind(code, buy, sell, now()));
  }
  await c.env.DB.batch(put);
  return c.redirect("/admin/counter-rates?done=saved", 303);
});
admin.post("/counter-rates/clear", async (c) => { await c.env.DB.prepare("DELETE FROM counter_rates").run(); return c.redirect("/admin/counter-rates?done=deleted", 303); });

/* Pages */

const pageUrl = (slug: string) => (slug === "home" ? "/" : slug === "motor-insurance" || slug === "currency-exchange" ? `/services/${slug}` : `/${slug}`);
admin.get("/pages", async (c) => show(c, "Pages", <table class="grid"><thead><tr><th scope="col">Page</th><th scope="col">Address</th><th scope="col">Updated</th></tr></thead>
  <tbody>{(await getPages(c.env.DB)).map((p) => <tr><th scope="row"><a href={`/admin/pages/${p.slug}`}>{p.title}</a></th><td><a href={pageUrl(p.slug)} target="_blank">{pageUrl(p.slug)}</a></td><td>{formatDate(p.updated_at)}</td></tr>)}</tbody></table>));

const MetaFields = ({ v }: { v: { meta_title?: string; meta_description?: string } }) => (
  <fieldset><legend>For Google and shared links</legend>
    <T name="meta_title" label="Title in search results" value={v.meta_title} required max={110} count={65} hint="Different on every page. Up to about 65 characters." />
    <A name="meta_description" label="Description in search results" value={v.meta_description} required rows={3} max={320} count={160} hint="One or two sentences. Up to about 160 characters." /></fieldset>
);
const BODY_HINT = "Use the buttons for headings, lists and links.";

const pageForm = async (c: Ctx, p: Page, error?: string) => show(c, `Edit: ${p.title}`, <form method="post" class="form" data-unsaved>
  <T name="title" label="Main heading" value={p.title} required max={120} /><A name="intro" label="Introduction" value={p.intro} rows={3} max={600} />
  <A name="body" label="Text" value={p.body} rows={22} md hint={BODY_HINT} />
  <PhotoPick media={await getMedia(c.env.DB)} value={p.photo_id} />
  <MetaFields v={p} /><div class="row"><button class="btn">Save page</button><a href={pageUrl(p.slug)} target="_blank">View page</a></div></form>, error, error ? 422 : 200);

admin.get("/pages/:slug", async (c) => {
  const p = await c.env.DB.prepare("SELECT * FROM pages WHERE slug = ?").bind(c.req.param("slug")).first<Page>();
  return p ? pageForm(c, p) : c.redirect("/admin/pages");
});
admin.post("/pages/:slug", async (c) => {
  const slug = c.req.param("slug");
  const old = await c.env.DB.prepare("SELECT * FROM pages WHERE slug = ?").bind(slug).first<Page>();
  if (!old) return c.redirect("/admin/pages", 303);
  const f = await c.req.parseBody();
  const p: Page = { ...old, title: str(f.title, 120), intro: str(f.intro, 600), body: str(f.body, 40000), meta_title: str(f.meta_title, 110), meta_description: str(f.meta_description, 320), photo_id: "photo_id" in f ? str(f.photo_id, 64) || null : old.photo_id };
  const clash = await c.env.DB.prepare("SELECT title FROM pages WHERE meta_title = ?1 AND slug <> ?2 UNION SELECT title FROM posts WHERE meta_title = ?1").bind(p.meta_title, slug).first<{ title: string }>();
  const problem = !p.title || !p.meta_title || !p.meta_description ? "Fill in the heading, search title and description." : clash ? `"${clash.title}" already uses that search title. Each page needs its own.` : null;
  if (problem) return pageForm(c, p, problem);
  await c.env.DB.prepare("UPDATE pages SET title=?,intro=?,body=?,meta_title=?,meta_description=?,photo_id=?,updated_at=? WHERE slug=?")
    .bind(p.title, p.intro, p.body, p.meta_title, p.meta_description, p.photo_id, now(), slug).run();
  return c.redirect(`/admin/pages/${slug}?done=saved`, 303);
});
admin.post("/preview", async (c) => c.html(markdown(str((await c.req.parseBody()).text, 40000))));

/* FAQ */

admin.get("/faq", async (c) => {
  const list = await rows<Faq>(c.env.DB.prepare("SELECT * FROM faqs ORDER BY category, position, id"));
  const t = await texts(c);
  return show(c, "FAQ", <><p><a class="btn" href="/admin/faq/new">Add a question</a></p>{FAQ_KEYS.map((k) => <section><h2>{t(`faq.${k}`)}</h2><table class="grid"><thead><tr><th scope="col">Question</th><th scope="col">Order</th><th scope="col">On the site</th></tr></thead>
    <tbody>{list.filter((f) => f.category === k).map((f) => <tr><th scope="row"><a href={`/admin/faq/${f.id}`}>{f.question}</a></th><td>{f.position}</td><td>{f.published ? "Yes" : "Hidden"}</td></tr>)}</tbody></table></section>)}</>);
});
const faqForm = async (c: Ctx, f: Partial<Faq>, error?: string) => { const t = await texts(c); return show(c, f.id ? "Edit question" : "Add a question", <><form method="post" class="form" data-unsaved>
  <T name="question" label="Question" value={f.question} required max={200} /><A name="answer" label="Answer" value={f.answer} required rows={7} md />
  <div class="field"><label for="category">Group</label><select id="category" name="category">{FAQ_KEYS.map((k) => <option value={k} selected={k === f.category}>{t(`faq.${k}`)}</option>)}</select></div>
  <T name="position" label="Order" type="number" value={f.position ?? 100} hint="Lower numbers come first." />
  <label class="check"><input type="checkbox" name="published" value="1" checked={f.published !== 0} /> Show on the site</label><div class="row"><button class="btn">Save question</button></div></form>
  {f.id && <Delete action={`/admin/faq/${f.id}/delete`} what="this question" />}</>, error, error ? 422 : 200); };
admin.get("/faq/new", (c) => faqForm(c, {}));
admin.get("/faq/:id", async (c) => { const f = await c.env.DB.prepare("SELECT * FROM faqs WHERE id = ?").bind(id(c)).first<Faq>(); return f ? faqForm(c, f) : c.redirect("/admin/faq"); });
admin.post("/faq/:id", async (c) => {
  const b = await c.req.parseBody();
  const f = { id: id(c) || undefined, question: str(b.question, 200), answer: str(b.answer, 5000), category: (FAQ_KEYS as readonly string[]).includes(str(b.category)) ? str(b.category) : "insurance", position: Number(b.position) || 0, published: b.published ? 1 : 0 };
  if (!f.question || !f.answer) return faqForm(c, f, "Fill in the question and the answer.");
  await (f.id ? c.env.DB.prepare("UPDATE faqs SET question=?,answer=?,category=?,position=?,published=? WHERE id=?").bind(f.question, f.answer, f.category, f.position, f.published, f.id)
    : c.env.DB.prepare("INSERT INTO faqs (question,answer,category,position,published) VALUES (?,?,?,?,?)").bind(f.question, f.answer, f.category, f.position, f.published)).run();
  return c.redirect("/admin/faq?done=saved", 303);
});
admin.post("/faq/:id/delete", async (c) => { await c.env.DB.prepare("DELETE FROM faqs WHERE id = ?").bind(id(c)).run(); return c.redirect("/admin/faq?done=deleted", 303); });

/* Advice posts */

admin.get("/advice", async (c) => {
  const list = await rows<Post>(c.env.DB.prepare("SELECT * FROM posts ORDER BY updated_at DESC, id DESC"));
  return show(c, "Advice", <><p><a class="btn" href="/admin/advice/new">Write a guide</a></p><table class="grid"><thead><tr><th scope="col">Title</th><th scope="col">Status</th><th scope="col">Updated</th></tr></thead>
    <tbody>{list.map((p) => <tr><th scope="row"><a href={`/admin/advice/${p.id}`}>{p.title}</a></th><td>{p.status === "published" ? "Published" : "Draft"}</td><td>{formatDate(p.updated_at)}</td></tr>)}</tbody></table></>);
});
const postForm = async (c: Ctx, p: Partial<Post>, error?: string) => show(c, p.id ? "Edit guide" : "Write a guide", <><form method="post" class="form" data-unsaved>
  <T name="title" label="Title" value={p.title} required max={120} /><T name="slug" label="Web address" value={p.slug} max={80} hint="The end of the link, such as renew-your-policy. Leave empty to make it from the title. Changing it breaks links already shared." />
  <A name="excerpt" label="Summary" value={p.excerpt} required rows={2} max={300} /><A name="body" label="Text" value={p.body} required rows={24} md hint={BODY_HINT} />
  <PhotoPick media={await getMedia(c.env.DB)} value={p.photo_id} /><MetaFields v={p} />
  <div class="field"><label for="status">Status</label><select id="status" name="status"><option value="draft" selected={p.status !== "published"}>Draft, hidden from visitors</option><option value="published" selected={p.status === "published"}>Published</option></select></div>
  <div class="row"><button class="btn">Save guide</button>{p.id && p.slug && <a href={`/advice/${p.slug}?preview=1`} target="_blank">View guide</a>}</div></form>
  {p.id && <Delete action={`/admin/advice/${p.id}/delete`} what="this guide" />}</>, error, error ? 422 : 200);
admin.get("/advice/new", (c) => postForm(c, {}));
admin.get("/advice/:id", async (c) => { const p = await c.env.DB.prepare("SELECT * FROM posts WHERE id = ?").bind(id(c)).first<Post>(); return p ? postForm(c, p) : c.redirect("/admin/advice"); });
admin.post("/advice/:id", async (c) => {
  const b = await c.req.parseBody();
  const title = str(b.title, 120);
  const p: Partial<Post> = { id: id(c) || undefined, title, slug: slugify(str(b.slug, 80) || title), excerpt: str(b.excerpt, 300), body: str(b.body, 40000), photo_id: str(b.photo_id, 64) || null,
    meta_title: str(b.meta_title, 110), meta_description: str(b.meta_description, 320), status: b.status === "published" ? "published" : "draft" };
  const clash = await c.env.DB.prepare("SELECT CASE WHEN slug = ?1 THEN 'slug' ELSE 'meta' END AS k FROM posts WHERE (slug = ?1 OR meta_title = ?2) AND id <> ?3 UNION SELECT 'meta' FROM pages WHERE meta_title = ?2")
    .bind(p.slug, p.meta_title, p.id ?? 0).first<{ k: string }>();
  const problem = !p.title || !p.slug || !p.excerpt || !p.body || !p.meta_title || !p.meta_description ? "Fill in the title, summary, text, search title and description."
    : clash ? (clash.k === "slug" ? "Another guide already uses that web address." : "Another page already uses that search title. Each page needs its own.") : null;
  if (problem) return postForm(c, p, problem);
  const common = [p.slug, p.title, p.excerpt, p.body, p.meta_title, p.meta_description, p.photo_id, p.status] as const;
  const first = p.status === "published" ? now() : null;
  const saved = p.id
    ? await c.env.DB.prepare("UPDATE posts SET slug=?,title=?,excerpt=?,body=?,meta_title=?,meta_description=?,photo_id=?,status=?,published_at=COALESCE(published_at,?),updated_at=? WHERE id=? RETURNING id").bind(...common, first, now(), p.id).first<{ id: number }>()
    : await c.env.DB.prepare("INSERT INTO posts (slug,title,excerpt,body,meta_title,meta_description,photo_id,status,published_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?) RETURNING id").bind(...common, first, now()).first<{ id: number }>();
  return c.redirect(saved ? `/admin/advice/${saved.id}?done=saved` : "/admin/advice", 303);
});
admin.post("/advice/:id/delete", async (c) => { await c.env.DB.prepare("DELETE FROM posts WHERE id = ?").bind(id(c)).run(); return c.redirect("/admin/advice?done=deleted", 303); });

/* Addresses */

const KINDS = { insurance: "Insurance", exchange: "Bureau de change", both: "Both. Write the name as: insurance name and bureau name" } as const;
admin.get("/places", async (c) => show(c, "Addresses", <><p><a class="btn" href="/admin/places/new">Add an address</a></p><table class="grid"><thead><tr><th scope="col">Name</th><th scope="col">Where</th><th scope="col">Opening hours</th></tr></thead>
  <tbody>{(await getLocations(c.env.DB)).map((l) => <tr><th scope="row"><a href={`/admin/places/${l.id}`}>{l.name}</a></th><td>{l.place}</td><td>{l.hours || "Not added yet"}</td></tr>)}</tbody></table></>));
const placeForm = async (c: Ctx, l: Partial<Location>, error?: string) => show(c, l.id ? "Edit address" : "Add an address", <><form method="post" class="form" data-unsaved>
  <T name="name" label="Name" value={l.name} required max={120} />
  <div class="field"><label for="business">What happens here</label><select id="business" name="business">{Object.entries(KINDS).map(([k, v]) => <option value={k} selected={k === l.business}>{v}</option>)}</select></div>
  <T name="place" label="Area" value={l.place} required max={160} /><T name="directions" label="Directions" value={l.directions} required max={200} hint="Use a landmark people know." />
  <A name="hours" label="Opening hours" value={l.hours} rows={3} max={300} hint="One line for each group of days, such as: Mon to Fri 08:00 to 17:00. Google can read that form." />
  <T name="phone" label="Phone at this counter" value={l.phone} max={30} hint="Leave empty to use the main number from Settings." />
  <T name="map_url" label="Google Maps link" type="url" value={l.map_url} max={500} hint="In Google Maps, find the door, press Share, and copy the link." />
  <PhotoPick media={await getMedia(c.env.DB)} value={l.photo_id} /><p class="small">A photo replaces the sketch map.</p><T name="position" label="Order" type="number" value={l.position ?? 10} /><div class="row"><button class="btn">Save address</button></div></form>
  {l.id && <Delete action={`/admin/places/${l.id}/delete`} what="this address" />}</>, error, error ? 422 : 200);
admin.get("/places/new", (c) => placeForm(c, {}));
admin.get("/places/:id", async (c) => { const l = await c.env.DB.prepare("SELECT * FROM locations WHERE id = ?").bind(id(c)).first<Location>(); return l ? placeForm(c, l) : c.redirect("/admin/places"); });
const httpUrl = (s: string) => { try { return /^https?:$/.test(new URL(s).protocol); } catch { return false; } };
admin.post("/places/:id", async (c) => {
  const b = await c.req.parseBody();
  const l = { id: id(c) || undefined, name: str(b.name, 120), business: (str(b.business) in KINDS ? str(b.business) : "both") as Location["business"], place: str(b.place, 160), directions: str(b.directions, 200), hours: str(b.hours, 300), phone: str(b.phone, 30), map_url: str(b.map_url, 500), photo_id: str(b.photo_id, 64) || null, position: Number(b.position) || 0 };
  const problem = !l.name || !l.place || !l.directions ? "Fill in the name, area and directions." : l.map_url && !httpUrl(l.map_url) ? "The map link should start with https://" : null;
  if (problem) return placeForm(c, l, problem);
  const v = [l.name, l.business, l.place, l.directions, l.hours, l.phone, l.map_url, l.photo_id, l.position] as const;
  await (l.id ? c.env.DB.prepare("UPDATE locations SET name=?,business=?,place=?,directions=?,hours=?,phone=?,map_url=?,photo_id=?,position=? WHERE id=?").bind(...v, l.id)
    : c.env.DB.prepare("INSERT INTO locations (name,business,place,directions,hours,phone,map_url,photo_id,position,slug) VALUES (?,?,?,?,?,?,?,?,?,?)").bind(...v, `${slugify(l.name).slice(0, 40)}-${randomId(2)}`)).run();
  return c.redirect("/admin/places?done=saved", 303);
});
admin.post("/places/:id/delete", async (c) => { await c.env.DB.prepare("DELETE FROM locations WHERE id = ?").bind(id(c)).run(); return c.redirect("/admin/places?done=deleted", 303); });

/* Photos. The browser shrinks them before they are sent. */

const MAX_BYTES = 1_500_000;
function imageType(b: Uint8Array) {
  const s = String.fromCharCode(...b.slice(0, 12));
  return s.startsWith("\xff\xd8\xff") ? "image/jpeg" : s.startsWith("\x89PNG") ? "image/png" : s.startsWith("RIFF") && s.slice(8) === "WEBP" ? "image/webp" : null;
}
admin.get("/photos", async (c) => show(c, "Photos", <>
  <p>Use real photos of your counters, staff and customers' vehicles, with permission from anyone who can be recognised. Photos are made smaller automatically before they are saved.</p>
  <form method="post" enctype="multipart/form-data" class="form panel" data-photo-form><h2>Add a photo</h2>
    <div class="field"><label for="file">Photo from your phone or computer</label><input id="file" type="file" accept="image/jpeg,image/png,image/webp" required data-photo-file /></div>
    <T name="alt" label="Describe the photo" required max={200} hint="For people who cannot see it, and for Google. Example: The ZENA counter at SIDO with the rates board behind it." />
    <p data-photo-status role="status"></p><button class="btn">Add photo</button><noscript><p>Adding photos needs JavaScript.</p></noscript></form>
  <ul class="photos">{(await getMedia(c.env.DB)).map((m) => <li><img src={`/media/${m.id}?size=small`} alt={m.alt} width={m.width} height={m.height} loading="lazy" />
    <form method="post" action={`/admin/photos/${m.id}`} class="form"><label for={`alt-${m.id}`}>Description</label><div class="joined"><input id={`alt-${m.id}`} name="alt" value={m.alt} required maxlength={200} /><button class="btn btn-plain">Save</button></div></form>
    <p class="small">{m.width} by {m.height}, {Math.round(m.bytes / 1024)} KB</p><Delete action={`/admin/photos/${m.id}/delete`} what="this photo" /></li>)}</ul></>));
admin.post("/photos", async (c) => {
  const f = await c.req.parseBody();
  const alt = str(f.alt, 200);
  const [width, height] = [Number(f.width), Number(f.height)];
  if (!(f.full instanceof File) || !(f.small instanceof File) || !alt) return c.json({ error: "Choose a photo and describe it." }, 422);
  const [full, small] = [new Uint8Array(await f.full.arrayBuffer()), new Uint8Array(await f.small.arrayBuffer())];
  const mime = imageType(full);
  if (!mime || imageType(small) !== mime) return c.json({ error: "That file is not a JPEG, PNG or WebP photo." }, 422);
  if (full.length > MAX_BYTES || small.length > MAX_BYTES) return c.json({ error: "The photo is still too large after shrinking. Try another one." }, 422);
  if (!(width > 0 && width <= 4000 && height > 0 && height <= 4000)) return c.json({ error: "The photo size could not be read." }, 422);
  const key = `${slugify(alt).slice(0, 50).replace(/-+$/, "") || "photo"}-${randomId(4)}`;
  await c.env.DB.batch([
    c.env.DB.prepare("INSERT INTO media VALUES (?,?,?,?,?,?,?)").bind(key, alt, mime, Math.round(width), Math.round(height), full.length, now()),
    c.env.DB.prepare("INSERT INTO media_files VALUES (?,'full',?)").bind(key, full), c.env.DB.prepare("INSERT INTO media_files VALUES (?,'small',?)").bind(key, small),
  ]);
  return c.json({ ok: true });
});
admin.post("/photos/:key", async (c) => {
  const alt = str((await c.req.parseBody()).alt, 200);
  if (alt) await c.env.DB.prepare("UPDATE media SET alt = ? WHERE id = ?").bind(alt, c.req.param("key")).run();
  return c.redirect("/admin/photos?done=saved", 303);
});
admin.post("/photos/:key/delete", async (c) => {
  const key = c.req.param("key");
  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM settings WHERE key IN ('logo_id', 'app_icon_id') AND value = ?").bind(key),
    ...["pages", "posts", "locations"].map((t) => c.env.DB.prepare(`UPDATE ${t} SET photo_id = NULL WHERE photo_id = ?`).bind(key)),
    c.env.DB.prepare("DELETE FROM media_files WHERE media_id = ?").bind(key), c.env.DB.prepare("DELETE FROM media WHERE id = ?").bind(key),
  ]);
  return c.redirect("/admin/photos?done=deleted", 303);
});

/* Newsletter */

const activeSubs = (c: Ctx) => rows<Subscriber>(c.env.DB.prepare("SELECT * FROM subscribers WHERE unsubscribed_at IS NULL ORDER BY created_at DESC"));
admin.get("/newsletter", async (c) => {
  const list = await activeSubs(c);
  return show(c, "Newsletter", <><p>This site collects addresses. To send an issue, download the list and import it into an email service such as Brevo or Mailchimp. Include each person's unsubscribe link, which is in the file.</p>
    {list.length ? <><p><a class="btn" href="/admin/newsletter.csv">Download the list</a></p><table class="grid"><thead><tr><th scope="col">Email</th><th scope="col">Joined</th><th scope="col">Came from</th><td></td></tr></thead>
      <tbody>{list.map((s) => <tr><th scope="row">{s.email}</th><td>{formatDate(s.created_at)}</td><td>{s.source}</td><td><Delete action={`/admin/newsletter/${s.token}/delete`} what={s.email} label="Remove" /></td></tr>)}</tbody></table></> : <p>Nobody has signed up yet.</p>}</>);
});
// A leading = + - or @ would run as a formula when the file is opened in Excel.
const csv = (s: string) => `"${(/^[=+\-@\t]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
admin.get("/newsletter.csv", async (c) => {
  const base = (await getSettings(c.env.DB)).site_url || new URL(c.req.url).origin;
  const lines = (await activeSubs(c)).map((s) => [s.email, s.created_at.slice(0, 10), s.source, `${base}/unsubscribe/${s.token}`].map(csv).join(","));
  return c.body(["email,joined,source,unsubscribe_link", ...lines].join("\r\n"), 200, { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="newsletter-${localDay()}.csv"` });
});
admin.post("/newsletter/:token/delete", async (c) => { await c.env.DB.prepare("DELETE FROM subscribers WHERE token = ?").bind(c.req.param("token")).run(); return c.redirect("/admin/newsletter?done=deleted", 303); });

/* Campaign links */

admin.get("/links", async (c) => {
  const s = await getSettings(c.env.DB);
  const base = s.site_url || new URL(c.req.url).origin;
  const seen = await rows<{ source: string; n: number }>(c.env.DB.prepare("SELECT source, COUNT(*) AS n FROM enquiries WHERE source <> '' GROUP BY source ORDER BY n DESC LIMIT 50"));
  return show(c, "Campaign links", <>
    <p>Make a separate link for each advert, poster or post. When someone follows it and sends a message, the message shows which link they used.</p>
    <form class="form panel" data-utm={base}>
      <div class="field"><label for="u-page">Page to open</label><select id="u-page">{(await getPages(c.env.DB)).map((p) => <option value={pageUrl(p.slug)}>{p.title}</option>)}</select></div>
      <T name="u-source" label="Where the link will appear" value="" hint="For example: whatsapp, facebook, poster" max={40} /><T name="u-medium" label="Type" value="" hint="For example: status, advert, qr-code" max={40} /><T name="u-campaign" label="Campaign name" value="" hint="For example: january-renewals" max={60} />
      <label for="u-out">Your link</label><div class="joined"><input id="u-out" readonly data-utm-out /><button type="button" class="btn" data-utm-copy>Copy link</button></div>
    </form>
    <h2>Messages by campaign</h2>{seen.length ? <table class="grid"><thead><tr><th scope="col">Campaign</th><th scope="col">Messages</th></tr></thead><tbody>{seen.map((r) => <tr><th scope="row">{r.source}</th><td>{r.n}</td></tr>)}</tbody></table> : <p>No messages have come from a campaign link yet.</p>}</>);
});

/* Settings */

const SETTINGS: [string, string, string, string?][] = [
  ["phone", "Main phone number", "Shown on the site with a call button.", "tel"], ["whatsapp", "WhatsApp number", "Adds the WhatsApp option to the Contact us button.", "tel"], ["email", "Email address", "", "email"],
  ["insurance_licence", "Insurance agent registration number", "From TIRA. Shown in the footer."], ["exchange_licence", "Bureau de change licence number", "From the Bank of Tanzania. Shown in the footer."],
  ["facebook", "Facebook page link", "", "url"], ["instagram", "Instagram link", "", "url"], ["tiktok", "TikTok link", "", "url"],
  ["site_url", "Website address", "Your own domain, such as https://www.example.co.tz. Add it after the domain is connected in Cloudflare. Search engines are told that this is the real address.", "url"],
  ["google_verification", "Google Search Console code", "Choose the HTML tag method in Search Console and paste the tag or just its code."], ["bing_verification", "Bing Webmaster code", "Optional. Paste the tag or just its code."],
];
const settingsForm = async (c: Ctx, v: Record<string, string>, error?: string) => { const media = await getMedia(c.env.DB); return show(c, "Settings", <form method="post" class="form" data-unsaved><p>Anything left empty stays hidden on the site.</p>
  {SETTINGS.map(([k, label, hint, type]) => <T name={k} label={label} hint={hint || undefined} type={type} value={v[k]} />)}
  {([["logo_id", "Logo", "Leave on BK to use the logo that comes with the site. To use another, add it under Photos first."], ["app_icon_id", "App icon", "For people who install the site. Use a square picture at least 512 wide. Phones that already have the app may take a few days to change it."]] as const).map(([k, label, hint]) => (
    <div class="field"><label for={k}>{label}</label><p class="small">{hint}</p><select id={k} name={k}><option value="">BK</option>{media.filter((m) => k === "logo_id" || (m.width === m.height && m.width >= 512)).map((m) => <option value={m.id} selected={m.id === v[k]}>{m.alt}</option>)}</select></div>))}
  <div class="row"><button class="btn">Save settings</button></div></form>, error, error ? 422 : 200); };
admin.get("/settings", async (c) => settingsForm(c, await getSettings(c.env.DB)));
admin.post("/settings", async (c) => {
  const f = await c.req.parseBody();
  const v: Record<string, string> = {};
  for (const [k] of SETTINGS) v[k] = str(f[k]);
  for (const k of ["logo_id", "app_icon_id"]) v[k] = str(f[k], 64);
  for (const k of ["google_verification", "bing_verification"]) v[k] = v[k].match(/content=["']([^"']+)["']/)?.[1] ?? v[k];
  let problem: string | null = null;
  for (const [k, label, , type] of SETTINGS) {
    if (!v[k]) continue;
    if (type === "url" && !httpUrl(v[k])) problem = `${label} should start with https://`;
    if (type === "email" && !isEmail(v[k])) problem = `${label} does not look right.`;
    if (type === "tel" && !/^\+?[\d\s()-]{9,20}$/.test(v[k])) problem = `${label} should be a full number, such as 0712 345 678.`;
  }
  if (/[<>"\s]/.test(v.google_verification + v.bing_verification)) problem = "The verification code should be one unbroken code, or the full tag.";
  if (problem) return settingsForm(c, v, problem);
  if (v.site_url) v.site_url = new URL(v.site_url).origin.replace(/^http:/, "https:");
  await c.env.DB.batch(Object.keys(v).map((k) => c.env.DB.prepare("INSERT INTO settings VALUES (?1,?2) ON CONFLICT(key) DO UPDATE SET value=?2").bind(k, v[k])));
  return c.redirect("/admin/settings?done=saved", 303);
});

/* Staff and own account */

const staffPage = async (c: Ctx, error?: string) => {
  const list = await rows<User>(c.env.DB.prepare("SELECT id,email,name,role,created_at FROM users ORDER BY id"));
  return show(c, "Staff", <>
    {list.map((u) => <section class="panel"><h2>{u.name}</h2><p>{u.email}. {u.role === "owner" ? "Owner: can change everything." : "Editor: everything except Settings and Staff."}</p>
      {u.id !== c.get("user").id && <><details><summary>Set a new password</summary><form method="post" action={`/admin/staff/${u.id}/password`} class="form"><Secret name={`password-${u.id}`} label={`New password for ${u.name}`} auto="new-password" hint="At least 10 characters. This signs them out everywhere." /><button class="btn btn-plain">Set password</button></form></details>
        <Delete action={`/admin/staff/${u.id}/delete`} what={`the account for ${u.name}`} label="Remove account" /></>}</section>)}
    <form method="post" class="form panel"><h2>Add a person</h2><T name="name" label="Name" required max={100} /><T name="email" label="Email" type="email" required /><Secret name="password" label="First password" auto="new-password" hint="At least 10 characters. Give it to them in person. They can change it under My account." />
      <div class="field"><label for="role">Role</label><select id="role" name="role"><option value="editor">Editor</option><option value="owner">Owner</option></select></div><button class="btn">Add person</button></form></>, error, error ? 422 : 200);
};
admin.get("/staff", (c) => staffPage(c));
admin.post("/staff", async (c) => {
  const f = await c.req.parseBody();
  const [name, email, password] = [str(f.name, 100), str(f.email, 254).toLowerCase(), typeof f.password === "string" ? f.password : ""];
  const problem = !name ? "Enter a name." : !isEmail(email) ? "Enter a valid email address." : passwordProblem(password)
    ?? ((await c.env.DB.prepare("SELECT 1 FROM users WHERE email = ?").bind(email).first()) ? "That email already has an account." : null);
  if (problem) return staffPage(c, problem);
  await c.env.DB.prepare("INSERT INTO users (email,name,pass_hash,role,created_at) VALUES (?,?,?,?,?)").bind(email, name, await hashPassword(password), f.role === "owner" ? "owner" : "editor", now()).run();
  return c.redirect("/admin/staff?done=saved", 303);
});
admin.post("/staff/:id/password", async (c) => {
  const p = (await c.req.parseBody())[`password-${id(c)}`];
  const password = typeof p === "string" ? p : "";
  const problem = passwordProblem(password);
  if (problem) return staffPage(c, problem);
  await c.env.DB.batch([c.env.DB.prepare("UPDATE users SET pass_hash = ? WHERE id = ?").bind(await hashPassword(password), id(c)), c.env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id(c))]);
  return c.redirect("/admin/staff?done=saved", 303);
});
admin.post("/staff/:id/delete", async (c) => {
  if (id(c) === c.get("user").id) return staffPage(c, "You cannot remove your own account.");
  await c.env.DB.batch([c.env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id(c)), c.env.DB.prepare("DELETE FROM users WHERE id = ?").bind(id(c))]);
  return c.redirect("/admin/staff?done=deleted", 303);
});

const accountPage = (c: Ctx, error?: string) => show(c, "My account", <><p>Signed in as {c.get("user").name}, {c.get("user").email}.</p>
  <form method="post" class="form panel"><h2>Change password</h2><Secret name="current" label="Current password" auto="current-password" /><Secret name="password" label="New password" auto="new-password" hint="At least 10 characters. Other devices will be signed out." /><button class="btn">Change password</button></form></>, error, error ? 422 : 200);
admin.get("/account", (c) => accountPage(c));
admin.post("/account", async (c) => {
  const f = await c.req.parseBody();
  const me = c.get("user").id;
  const password = typeof f.password === "string" ? f.password : "";
  if (!(await withinLimit(c.env.DB, `account:${me}`, 10, 15))) return accountPage(c, "Too many attempts. Wait 15 minutes and try again.");
  const row = await c.env.DB.prepare("SELECT pass_hash FROM users WHERE id = ?").bind(me).first<{ pass_hash: string }>();
  if (!(await verifyPassword(typeof f.current === "string" ? f.current.slice(0, 200) : "", row?.pass_hash))) return accountPage(c, "The current password is wrong.");
  const problem = passwordProblem(password);
  if (problem) return accountPage(c, problem);
  await c.env.DB.batch([c.env.DB.prepare("UPDATE users SET pass_hash = ? WHERE id = ?").bind(await hashPassword(password), me), c.env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(me)]);
  await startSession(c, me);
  return c.redirect("/admin/account?done=saved", 303);
});

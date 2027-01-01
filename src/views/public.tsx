import { raw } from "hono/html";
import type { Child } from "hono/jsx";
import type { Faq, Location, Page, Post, Site } from "../types.ts";
import type { RatesView } from "../db.ts";
import { BOT_URL, CURRENCIES, formatRate } from "../rates.ts";
import { formatDate, formatDateTime, intlPhone, markdown, plainText } from "../util.ts";
import { CopyButton, Layout, Photo, SearchForm, TextLink, type Head } from "./layout.tsx";
import * as seo from "../seo.ts";

const Body = ({ text }: { text: string }) => (text ? <div class="prose">{raw(markdown(text))}</div> : null);

const Crumbs = ({ trail }: { trail: { name: string; path: string }[] }) => (
  <nav class="crumbs" aria-label="Breadcrumb"><ol>
    {trail.map((t, i) => <li>{i === trail.length - 1 ? <span aria-current="page">{t.name}</span> : <a href={t.path}>{t.name}</a>}</li>)}
  </ol></nav>
);

const PageTop = ({ page, trail, children }: { page: { title: string; intro: string }; trail: { name: string; path: string }[]; children?: Child }) => (
  <div class="wrap page-top">
    <Crumbs trail={trail} />
    <h1>{page.title}</h1>
    {page.intro && <p class="lead">{page.intro}</p>}
    {children}
  </div>
);

const pageHead = (site: Site, page: Page, image: string, graph: Record<string, unknown>[] = [], trail?: { name: string; path: string }[]): Head => ({
  title: page.meta_title, description: page.meta_description, modified: page.updated_at,
  image: page.photo_id ? `/media/${page.photo_id}` : `/og/${image}.jpg`,
  imageAlt: page.photo_id ? site.media.get(page.photo_id)?.alt : page.title,
  graph: [...graph, ...(trail ? [seo.breadcrumbs(site, trail)] : [])],
});

const home = { name: "Home", path: "/" };
const services = { name: "Services", path: "/services" };

/* Rates */

const mainCodes = (site: Site) => site.t("rates.main").toUpperCase().split(/[^A-Z]+/).filter(Boolean);

const RatesNote = ({ site, view }: { site: Site; view: RatesView }) => {
  if (!view.tradeDate) return null;
  const [before, after] = site.t("rates.note").split("{date}");
  return <p class="rates-note">{before}{after !== undefined && <b data-trade-date>{formatDate(view.tradeDate)}</b>}{after}</p>;
};

export const RatesTable = ({ site, view, codes, full }: { site: Site; view: RatesView; codes?: string[]; full?: boolean }) => {
  const { t } = site;
  const rows = codes ? codes.flatMap((c) => view.rates.find((r) => r.code === c) ?? []) : view.rates;
  const counter = view.counter.size > 0;
  if (!rows.length) return <p class="rates-empty">{t("rates.empty")} <a href={BOT_URL} rel="noopener">{t("rates.source")}</a></p>;
  return (
    <div class="table-scroll" tabindex={0} role="region" aria-label="Exchange rates">
      <table class="rates" data-rates>
        <caption class="sr">Exchange rates in Tanzanian shillings, {formatDate(view.tradeDate)}</caption>
        <thead>
          <tr><th scope="col">{t("rates.currency")}</th><th scope="col">{t("rates.buying")}</th><th scope="col">{t("rates.selling")}</th>{full && <th scope="col" class="mean">{t("rates.mean")}</th>}
            {counter && <><th scope="col" class="ours">{t("rates.we_buy")}</th><th scope="col" class="ours">{t("rates.we_sell")}</th></>}</tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const c = view.counter.get(r.code);
            return (
              <tr data-code={r.code} data-buy={r.buy} data-sell={r.sell}>
                <th scope="row"><b>{r.code}</b> <span>{CURRENCIES[r.code]}</span></th>
                <td data-f="buy">{formatRate(r.buy)}</td><td data-f="sell">{formatRate(r.sell)}</td>{full && <td class="mean" data-f="mean">{formatRate(r.mean)}</td>}
                {counter && <><td class="ours">{c ? formatRate(c.buy) : t("rates.ask")}</td><td class="ours">{c ? formatRate(c.sell) : t("rates.ask")}</td></>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

const Converter = ({ site, view, heading }: { site: Site; view: RatesView; heading?: boolean }) => {
  const { t } = site;
  return view.rates.length ? (
    <form class="converter" data-converter data-about={t("conv.about")} data-word={t("conv.word")} data-empty={t("conv.empty")} hidden aria-label={t("conv.title")}>
      {heading && <h2>{t("conv.title")}</h2>}
      <fieldset class="switch">
        <legend class="sr">{t("conv.title")}</legend>
        <label><input type="radio" name="side" value="buy" checked /><span>{t("conv.foreign")}</span></label>
        <label><input type="radio" name="side" value="sell" /><span>{t("conv.shillings")}</span></label>
      </fieldset>
      <div class="conv-row">
        <div><label for="conv-amount">{t("conv.amount")}</label><input id="conv-amount" inputmode="decimal" value="100" autocomplete="off" maxlength={14} /></div>
        <div><label for="conv-code">{t("conv.currency")}</label>
          <select id="conv-code">{view.rates.map((r) => <option value={r.code} data-buy={r.buy} data-sell={r.sell}>{r.code} {CURRENCIES[r.code]}</option>)}</select></div>
      </div>
      <output data-answer for="conv-amount conv-code"></output>
      <p class="small">{t("conv.note")}</p>
    </form>
  ) : null;
};

/* Places */

const SketchSido = ({ site }: { site: Site }) => {
  const [[a, a2 = ""] = [""]] = site.t.rows("map.sido_a"), [[b, b2 = ""] = [""]] = site.t.rows("map.sido_b");
  const area = site.t("map.sido_area"), near = site.t("map.sido_near");
  return (
    <svg class="sketch" viewBox="0 0 560 290" role="img" aria-label={`Sketch map: ${a} and ${b} side by side at ${area}, next to ${near}`}>
      <rect x="12" y="12" width="536" height="206" rx="16" class="sk-yard" /><text x="32" y="44" class="sk-area">{area}</text>
      <rect x="32" y="62" width="186" height="134" rx="12" class="sk-other" /><text x="125" y="135" class="sk-name" text-anchor="middle">{near}</text>
      <rect x="230" y="62" width="144" height="134" rx="12" class="sk-ins" /><text x="302" y="126" class="sk-on-ins" text-anchor="middle">{a}</text><text x="302" y="150" class="sk-on-ins sk-sub" text-anchor="middle">{a2}</text>
      <rect x="384" y="62" width="144" height="134" rx="12" class="sk-exc" /><text x="456" y="126" class="sk-on-exc" text-anchor="middle">{b}</text><text x="456" y="150" class="sk-on-exc sk-sub" text-anchor="middle">{b2}</text>
      <rect x="0" y="234" width="560" height="40" class="sk-road" /><path d="M10 254h540" class="sk-line" />
    </svg>
  );
};
const SketchKisiwani = ({ site }: { site: Site }) => {
  const [[a, a2 = ""] = [""]] = site.t.rows("map.kisiwani_a");
  const area = site.t("map.kisiwani_area"), near = site.t("map.kisiwani_near");
  return (
    <svg class="sketch" viewBox="0 0 560 290" role="img" aria-label={`Sketch map: ${a} is across the road from ${near}, ${area}`}>
      <text x="32" y="36" class="sk-area">{area}</text>
      <rect x="130" y="52" width="300" height="76" rx="12" class="sk-other" /><text x="280" y="97" class="sk-name" text-anchor="middle">{near}</text>
      <rect x="0" y="142" width="560" height="40" class="sk-road" /><path d="M10 162h540" class="sk-line" />
      <rect x="180" y="196" width="200" height="80" rx="12" class="sk-exc" /><text x="280" y="233" class="sk-on-exc" text-anchor="middle">{a}</text><text x="280" y="257" class="sk-on-exc sk-sub" text-anchor="middle">{a2}</text>
    </svg>
  );
};
const SKETCHES: Record<string, typeof SketchSido> = { sido: SketchSido, kisiwani: SketchKisiwani };

const Places = ({ site, locations }: { site: Site; locations: Location[] }) => (
  <div class="places">
    {locations.map((l) => {
      const Sketch = SKETCHES[l.slug];
      const phone = l.phone || site.settings.phone;
      return (
        <article class="place" id={l.slug}>
          {l.photo_id && site.media.has(l.photo_id)
            ? <Photo site={site} id={l.photo_id} sizes="(min-width: 800px) 50vw, 100vw" />
            : Sketch && <figure><Sketch site={site} /><figcaption>{site.t("map.caption")}</figcaption></figure>}
          <div class="place-text">
            <h3>{l.name}</h3>
            <address>{l.place}<br />{l.directions}</address>
            {l.hours && <p class="hours">{l.hours.split("\n").map((h, i) => <>{i > 0 && <br />}{h}</>)}</p>}
            <p class="place-do">
              {phone && <a href={`tel:+${intlPhone(phone)}`}>{site.t("place.call")} {phone}</a>}
              {l.map_url && <a href={l.map_url} rel="noopener" target="_blank">{site.t("place.map")}<span class="sr"> (opens in a new tab)</span></a>}
              <CopyButton text={`${l.name}, ${l.place}. ${l.directions}`} label={site.t("place.copy")} />
            </p>
          </div>
        </article>
      );
    })}
  </div>
);

const PostList = ({ posts, level = 2 }: { posts: Post[]; level?: 2 | 3 }) => {
  const H = `h${level}` as "h2";
  return (
    <ul class="post-list">
      {posts.map((p) => <li><H><a href={`/advice/${p.slug}`}>{p.title}</a></H><p>{p.excerpt}</p><p class="small">Updated <time datetime={p.updated_at}>{formatDate(p.updated_at)}</time></p></li>)}
    </ul>
  );
};

/* Pages */

export const HomePage = (p: { site: Site; page: Page; view: RatesView; locations: Location[]; posts: Post[] }) => {
  const { site } = p, { t } = site;
  return (
    <Layout site={site} head={pageHead(site, p.page, "home", [seo.organization(site), seo.website(site), ...seo.businesses(site, p.locations)])}>
      <section class="hero">
        <div class="wrap hero-grid">
          <div class="hero-words">
            <h1>{p.page.title}</h1>
            <p class="lead">{p.page.intro}</p>
            <p class="row"><TextLink site={site} k="home.primary" class="btn btn-sun" /><TextLink site={site} k="home.secondary" class="btn btn-ghost" /></p>
          </div>
          <div class="tool-card" data-tabs>
            <div role="tablist" aria-label="Quick tools" class="tool-tabs" hidden>
              <button type="button" role="tab" id="tab-money" aria-controls="pane-money" aria-selected="true">{t("home.tab_money")}</button>
              <button type="button" role="tab" id="tab-car" aria-controls="pane-car" aria-selected="false" tabindex={-1}>{t("home.tab_vehicle")}</button>
            </div>
            <div id="pane-money" data-pane><Converter site={site} view={p.view} /><RatesNote site={site} view={p.view} /></div>
            <div id="pane-car" data-pane>
              <form action="/contacts" class="plate-form">
                <p>{t("home.vehicle_intro")}</p>
                <input type="hidden" name="topic" value="insurance" />
                <label for="plate">{t("contact.plate").split(",")[0]}</label>
                <div class="plate"><input id="plate" name="plate" autocomplete="off" autocapitalize="characters" spellcheck={false} maxlength={12} required aria-describedby="plate-hint" /></div>
                <p class="small" id="plate-hint">{t("contact.plate_hint")}</p>
                <button class="btn">{t("home.vehicle_button")}</button>
              </form>
              <p><TextLink site={site} k="home.vehicle_link" /></p>
            </div>
          </div>
        </div>
      </section>
      <section class="wrap band" aria-labelledby="biz-h">
        <h2 id="biz-h">{t("home.business_title")}</h2>
        <div class="duo">
          <section class="block block-sun" aria-labelledby="ins-h">
            <h3 id="ins-h">{t("home.ins_title")}</h3><p>{t("home.ins_text")}</p>
            <ul class="big-links">{t.links("home.ins_links").map((l) => <li><a href={l.href}>{l.label}</a></li>)}</ul>
          </section>
          <section class="block block-deep" aria-labelledby="exc-h">
            <div class="block-head"><h3 id="exc-h">{t("home.exc_title")}</h3><TextLink site={site} k="home.exc_link" /></div>
            <RatesTable site={site} view={p.view} codes={mainCodes(site)} />
          </section>
        </div>
      </section>
      {p.page.photo_id && site.media.has(p.page.photo_id) && <div class="wrap"><Photo site={site} id={p.page.photo_id} sizes="(min-width: 1200px) 1140px, 100vw" /></div>}
      <section class="wrap band" aria-labelledby="places-h"><h2 id="places-h">{t("home.places_title")}</h2><Places site={site} locations={p.locations} /></section>
      {p.posts.length > 0 && (
        <section class="band tint"><div class="wrap split">
          <div><h2>{t("home.advice_title")}</h2><p><TextLink site={site} k="home.advice_link" /></p></div>
          <PostList posts={p.posts.slice(0, 3)} level={3} />
        </div></section>
      )}
      {p.page.body && <div class="wrap band"><Body text={p.page.body} /></div>}
    </Layout>
  );
};

const PagePhoto = ({ site, page }: { site: Site; page: Page }) =>
  page.photo_id && site.media.has(page.photo_id) ? <div class="wrap band-s"><Photo site={site} id={page.photo_id} sizes="(min-width: 1200px) 1140px, 100vw" eager /></div> : null;

export const AboutPage = (p: { site: Site; page: Page; locations: Location[] }) => {
  const trail = [home, { name: "About us", path: "/about-us" }];
  return (
    <Layout site={p.site} head={pageHead(p.site, p.page, "about-us", [seo.organization(p.site), ...seo.businesses(p.site, p.locations)], trail)}>
      <PageTop page={p.page} trail={trail} />
      <PagePhoto site={p.site} page={p.page} />
      <div class="wrap band-s"><Body text={p.page.body} /></div>
      <section class="wrap band"><h2>{p.site.t("home.places_title")}</h2><Places site={p.site} locations={p.locations} /></section>
    </Layout>
  );
};

export const ServicesPage = (p: { site: Site; page: Page; view: RatesView }) => {
  const trail = [home, services], { t } = p.site;
  return (
    <Layout site={p.site} head={pageHead(p.site, p.page, "services", [], trail)}>
      <PageTop page={p.page} trail={trail} />
      <PagePhoto site={p.site} page={p.page} />
      <section class="wrap band-s" id="rates">
        <div class="block block-plain service">
          <div><h2>{t("services.exc_title")}</h2><p>{t("services.exc_text")}</p><p><a class="btn" href="/services/currency-exchange">{t("services.exc_button")}</a></p><Converter site={p.site} view={p.view} /></div>
          <div class="block block-deep"><h3>{t("rates.title")}</h3><RatesNote site={p.site} view={p.view} /><RatesTable site={p.site} view={p.view} codes={mainCodes(p.site)} /></div>
        </div>
      </section>
      <section class="wrap band-s">
        <div class="block block-sun split">
          <div><h2>{t("services.ins_title")}</h2><p>{t("services.ins_text")}</p></div>
          <ul class="big-links">{t.links("services.ins_links").map((l) => <li><a href={l.href}>{l.label}</a></li>)}</ul>
        </div>
      </section>
      {p.page.body && <div class="wrap band"><Body text={p.page.body} /></div>}
    </Layout>
  );
};

export const MotorPage = (p: { site: Site; page: Page; faqs: Faq[]; locations: Location[] }) => {
  const trail = [home, services, { name: "Motor insurance", path: "/services/motor-insurance" }];
  const { t } = p.site, [kinds = [], ...cover] = t.rows("motor.table");
  const provider = seo.businesses(p.site, p.locations).find((b) => b["@type"] === "InsuranceAgency");
  return (
    <Layout site={p.site} head={pageHead(p.site, p.page, "motor-insurance", [{ "@type": "Service", serviceType: "Motor vehicle insurance", name: p.page.title, areaServed: "Kigamboni, Dar es Salaam", provider }], trail)}>
      <PageTop page={p.page} trail={trail}><p><a class="btn btn-sun" href="/contacts?topic=insurance">{t("motor.button")}</a></p></PageTop>
      <PagePhoto site={p.site} page={p.page} />
      {cover.length > 0 && (
        <section class="wrap band-s" id="compare-cover">
          <div class="block block-plain">
            <h2>{t("motor.table_title")}</h2>
            <div class="table-scroll" tabindex={0} role="region" aria-label="Cover comparison">
              <table class="cover">
                <thead><tr><td></td>{kinds.map((k) => <th scope="col">{k}</th>)}</tr></thead>
                <tbody>{cover.map(([what, ...cells]) => <tr><th scope="row">{what}</th>{kinds.map((k, i) => <td data-label={k} class={/^no$/i.test(cells[i] ?? "") ? "no" : "yes"}>{cells[i] ?? ""}</td>)}</tr>)}</tbody>
              </table>
            </div>
            <p class="small">{t("motor.table_note")}</p>
          </div>
        </section>
      )}
      <div class="wrap band"><Body text={p.page.body} /></div>
      <section class="wrap band-s split"><div><h2>{t("motor.faq_title")}</h2><p><a href="/faq">{t("faq.all")}</a></p></div><FaqList faqs={p.faqs.filter((f) => f.category === "insurance").slice(0, 4)} level={3} anchors={false} /></section>
    </Layout>
  );
};

export const ExchangePage = (p: { site: Site; page: Page; view: RatesView; locations: Location[] }) => {
  const trail = [home, services, { name: "Currency exchange", path: "/services/currency-exchange" }], { t } = p.site;
  const provider = seo.businesses(p.site, p.locations).filter((b) => b["@type"] === "FinancialService");
  const specs = p.view.rates.filter((r) => mainCodes(p.site).includes(r.code)).map((r) => ({
    "@type": "ExchangeRateSpecification", currency: r.code, currentExchangeRate: { "@type": "UnitPriceSpecification", price: r.mean, priceCurrency: "TZS", validFrom: r.trade_date },
  }));
  return (
    <Layout site={p.site} head={pageHead(p.site, p.page, "currency-exchange", [{ "@type": "Service", serviceType: "Currency exchange", name: p.page.title, areaServed: "Kigamboni, Dar es Salaam", provider }, ...specs], trail)}>
      <PageTop page={p.page} trail={trail} />
      <PagePhoto site={p.site} page={p.page} />
      <div class="wrap band-s rates-layout" id="rates">
        <section class="block block-deep" aria-labelledby="rates-h">
          <h2 id="rates-h">{t("rates.title")}</h2>
          <RatesNote site={p.site} view={p.view} />
          <RatesTable site={p.site} view={p.view} full />
          <p class="small">{p.view.checkedAt && <>Last read from the Bank on <time data-checked datetime={p.view.checkedAt}>{formatDateTime(p.view.checkedAt)}</time>, Dar es Salaam time. </>}<a href={BOT_URL} rel="noopener" target="_blank">{t("rates.source")}<span class="sr"> at the Bank of Tanzania (opens in a new tab)</span></a></p>
        </section>
        <div class="side"><div class="block block-plain"><Converter site={p.site} view={p.view} heading /></div></div>
      </div>
      <div class="wrap band"><Body text={p.page.body} /></div>
      <section class="wrap band-s"><h2>{t("exchange.places_title")}</h2><Places site={p.site} locations={p.locations.filter((l) => l.business !== "insurance")} /></section>
    </Layout>
  );
};

export const TOPIC_KEYS = ["insurance", "claim", "exchange", "other"] as const;
export type FormValues = { topic?: string; name?: string; phone?: string; email?: string; plate?: string; message?: string };

const Field = ({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: Child }) => (
  <div class="field"><label for={id}>{label}</label>{hint && <p class="small" id={`${id}-hint`}>{hint}</p>}{children}{error && <p class="error" id={`${id}-err`}>{error}</p>}</div>
);

export const ContactPage = (p: { site: Site; page: Page; locations: Location[]; values: FormValues; errors: Record<string, string>; sent: boolean }) => {
  const trail = [home, { name: "Contacts", path: "/contacts" }];
  const { values: v, errors: e } = p;
  const s = p.site.settings, { t } = p.site;
  const a = (k: string, hint = false) => ({ "aria-invalid": e[k] ? "true" : undefined, "aria-describedby": [hint && `${k}-hint`, e[k] && `${k}-err`].filter(Boolean).join(" ") || undefined });
  return (
    <Layout site={p.site} head={{ ...pageHead(p.site, p.page, "contacts", seo.businesses(p.site, p.locations), trail), canonical: "/contacts" }}>
      <PageTop page={p.page} trail={trail} />
      {(s.phone || s.whatsapp || s.email) && (
        <ul class="wrap ways">
          {s.phone && <li><span>{t("contact.phone")}</span><a href={`tel:+${intlPhone(s.phone)}`}>{s.phone}</a><CopyButton text={s.phone} label="Copy" /></li>}
          {s.whatsapp && <li><span>WhatsApp</span><a href={`https://wa.me/${intlPhone(s.whatsapp)}`} rel="noopener">{s.whatsapp}</a><CopyButton text={s.whatsapp} label="Copy" /></li>}
          {s.email && <li><span>{t("contact.email")}</span><a href={`mailto:${s.email}`}>{s.email}</a><CopyButton text={s.email} label="Copy" /></li>}
        </ul>
      )}
      <div class="wrap band-s contact-grid">
        <section id="message" class="block block-plain" aria-labelledby="msg-h">
          {p.sent ? (
            <div class="sent" role="status"><h2 id="msg-h">{t("contact.sent_title")}</h2>
              <p>{t("contact.sent_text")}</p>
              <p><a href="/contacts#message">Send another message</a></p></div>
          ) : (
            <>
              <h2 id="msg-h">{t("contact.title")}</h2>
              {Object.keys(e).length > 0 && <p class="error-top" role="alert">{e.form ?? "Your message was not sent. Check the fields marked below."}</p>}
              <form method="post" action="/contacts#message" class="form" novalidate>
                <Field id="topic" label={t("contact.topic")}><select id="topic" name="topic">{TOPIC_KEYS.map((k) => <option value={k} selected={v.topic === k}>{t(`contact.topic_${k}`)}</option>)}</select></Field>
                <Field id="name" label={t("contact.name")} error={e.name}><input id="name" name="name" autocomplete="name" value={v.name} required maxlength={100} {...a("name")} /></Field>
                <div class="two">
                  <Field id="phone" label={t("contact.phone")} error={e.phone}><input id="phone" name="phone" type="tel" autocomplete="tel" value={v.phone} maxlength={30} {...a("phone")} /></Field>
                  <Field id="email" label={t("contact.email")} error={e.email}><input id="email" name="email" type="email" autocomplete="email" value={v.email} maxlength={254} {...a("email")} /></Field>
                </div>
                <p class="small">{t("contact.either")}</p>
                <div data-plate-field><Field id="plate" label={t("contact.plate")} hint={t("contact.plate_hint")}><input id="plate" name="plate" autocomplete="off" autocapitalize="characters" value={v.plate} maxlength={12} {...a("plate", true)} /></Field></div>
                <Field id="msg" label={t("contact.message")} error={e.message}><textarea id="msg" name="message" rows={6} required maxlength={3000} aria-invalid={e.message ? "true" : undefined} aria-describedby={e.message ? "msg-err" : undefined}>{v.message}</textarea></Field>
                <label class="trap" aria-hidden="true">Leave this empty <input name="website" tabindex={-1} autocomplete="off" /></label>
                <input type="hidden" name="source" data-source />
                <p class="small">{t("contact.privacy")} <a href="/privacy-policy">Privacy policy</a></p>
                <button class="btn">{t("contact.button")}</button>
              </form>
            </>
          )}
        </section>
        <section aria-labelledby="places-h" class="stack"><h2 id="places-h">{t("contact.places_title")}</h2><Places site={p.site} locations={p.locations} /></section>
      </div>
      {p.page.body && <div class="wrap band"><Body text={p.page.body} /></div>}
    </Layout>
  );
};

const FaqList = ({ faqs, level, anchors = true }: { faqs: Faq[]; level: 2 | 3; anchors?: boolean }) => {
  const H = `h${level}` as "h3";
  return <div class="faqs">{faqs.map((f) => <details id={anchors ? `q${f.id}` : undefined}><summary><H>{f.question}</H></summary><Body text={f.answer} /></details>)}</div>;
};

export const FAQ_KEYS = ["insurance", "exchange", "visit"] as const;

export const FaqPage = (p: { site: Site; page: Page; faqs: Faq[] }) => {
  const trail = [home, { name: "FAQ", path: "/faq" }];
  return (
    <Layout site={p.site} head={pageHead(p.site, p.page, "faq", p.faqs.length ? [seo.faqPage(p.faqs)] : [], trail)}>
      <PageTop page={p.page} trail={trail}><p><button type="button" class="btn" data-open-all={p.site.t("faq.open")} data-close-all={p.site.t("faq.close")} hidden>{p.site.t("faq.open")}</button></p></PageTop>
      {FAQ_KEYS.map((key) => {
        const group = p.faqs.filter((f) => f.category === key);
        return group.length ? <section class="wrap band-s split" id={key}><h2>{p.site.t(`faq.${key}`)}</h2><FaqList faqs={group} level={3} /></section> : null;
      })}
      <div class="wrap band"><Body text={p.page.body} /><p><TextLink site={p.site} k="faq.more" /></p></div>
    </Layout>
  );
};

export const AdvicePage = (p: { site: Site; page: Page; posts: Post[] }) => {
  const trail = [home, { name: "Advice", path: "/advice" }];
  return (
    <Layout site={p.site} head={pageHead(p.site, p.page, "advice", [], trail)}>
      <PageTop page={p.page} trail={trail} />
      <div class="wrap band-s">{p.posts.length ? <PostList posts={p.posts} /> : <p>{p.site.t("advice.empty")}</p>}<Body text={p.page.body} /></div>
    </Layout>
  );
};

export const PostPage = (p: { site: Site; post: Post; others: Post[]; preview?: boolean }) => {
  const { site, post } = p;
  const url = `${site.base}/advice/${post.slug}`;
  const utm = (source: string) => `${url}?utm_source=${source}&utm_medium=share&utm_campaign=${post.slug}`;
  const trail = [home, { name: "Advice", path: "/advice" }, { name: post.title, path: `/advice/${post.slug}` }];
  const words = plainText(post.body).split(" ").length;
  return (
    <Layout site={site} head={{
      title: post.meta_title, description: post.meta_description, type: "article", noindex: p.preview, published: post.published_at ?? undefined, modified: post.updated_at,
      image: post.photo_id ? `/media/${post.photo_id}` : "/og/advice.jpg", imageAlt: (post.photo_id && site.media.get(post.photo_id)?.alt) || post.title,
      graph: [seo.article(site, post), seo.breadcrumbs(site, trail)],
    }}>
      {p.preview && <p class="preview">Draft preview. Only signed-in staff can see this page.</p>}
      <article>
        <PageTop page={{ title: post.title, intro: post.excerpt }} trail={trail}>
          <p class="small dates">
            {post.published_at && <>Published <time datetime={post.published_at}>{formatDate(post.published_at)}</time>. </>}
            Updated <time datetime={post.updated_at}>{formatDate(post.updated_at)}</time>. {Math.max(1, Math.round(words / 200))} minute read.
          </p>
        </PageTop>
        <div class="wrap band-s">
          <Photo site={site} id={post.photo_id} sizes="(min-width: 1200px) 1140px, 100vw" eager />
          <Body text={post.body} />
          <div class="share"><h2>{site.t("advice.share")}</h2>
            <p><a href={`https://wa.me/?text=${encodeURIComponent(`${post.title} ${utm("whatsapp")}`)}`} rel="noopener">WhatsApp</a>
              <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(utm("facebook"))}`} rel="noopener">Facebook</a>
              <CopyButton text={utm("copied_link")} label="Copy link" /></p></div>
        </div>
      </article>
      {p.others.length > 0 && <section class="wrap band split"><h2>{site.t("advice.more")}</h2><PostList posts={p.others} level={3} /></section>}
    </Layout>
  );
};

export const TextPage = (p: { site: Site; page: Page; name: string }) => {
  const trail = [home, { name: p.name, path: `/${p.page.slug}` }];
  return (
    <Layout site={p.site} head={pageHead(p.site, p.page, "home", [], trail)}>
      <PageTop page={p.page} trail={trail}><p class="small">Updated <time datetime={p.page.updated_at}>{formatDate(p.page.updated_at)}</time></p></PageTop>
      <div class="wrap band-s"><Body text={p.page.body} /></div>
    </Layout>
  );
};

export type Hit = { title: string; path: string; text: string; kind: string };
export const SearchPage = (p: { site: Site; q: string; hits: Hit[] }) => {
  const { t } = p.site, name = t("brand.name");
  return (
    <Layout site={p.site} head={{ title: p.q ? `Search results for "${p.q}" | ${name}` : `Search this site | ${name}`, description: `Search the ${name} website for insurance help, exchange rates, guides and directions.`, noindex: true, canonical: "/search" }}>
      <PageTop page={{ title: t("search.title"), intro: "" }} trail={[home, { name: t("search.title"), path: "/search" }]}><SearchForm site={p.site} id="q" value={p.q} /></PageTop>
      <div class="wrap band-s">
        {p.q && <p role="status">{p.hits.length === 0 ? <>{t("search.none")} <a href="/contacts">{t("help.form")}</a></> : `${p.hits.length} ${p.hits.length === 1 ? "result" : "results"} for "${p.q}"`}</p>}
        <ul class="post-list">{p.hits.map((h) => <li><h2><a href={h.path}>{h.title}</a></h2><p>{h.text}</p><p class="small">{h.kind}</p></li>)}</ul>
      </div>
    </Layout>
  );
};

export const MessagePage = (p: { site: Site; title: string; text: string; topic: string; children?: Child }) => (
  <Layout site={p.site} head={{ title: `${p.topic} | ${p.site.t("brand.name")}`, description: p.text, noindex: true, canonical: null }}>
    <div class="wrap page-top message"><h1>{p.title}</h1><p class="lead">{p.text}</p>{p.children}</div>
  </Layout>
);

export const NotFoundPage = ({ site }: { site: Site }) => (
  <Layout site={site} head={{ title: `Page not found | ${site.t("brand.name")}`, description: site.t("lost.text"), noindex: true, canonical: null }}>
    <div class="wrap page-top message lost">
      <div>
        <h1>{site.t("lost.title")}</h1>
        <p class="lead">{site.t("lost.text")}</p>
        <SearchForm site={site} id="q" />
        <ul class="big-links">{site.t.links("lost.links").map((l) => <li><a href={l.href}>{l.label}</a></li>)}</ul>
      </div>
      <p class="plate plate-404" aria-hidden="true">T 404 KGB</p>
    </div>
  </Layout>
);

import { raw } from "hono/html";
import type { Child } from "hono/jsx";
import type { Faq, Location, Page, Post, Site } from "../types.ts";
import type { RatesView } from "../db.ts";
import { BOT_URL, CURRENCIES, MAIN_CODES, formatRate } from "../rates.ts";
import { formatDate, formatDateTime, intlPhone, markdown, plainText } from "../util.ts";
import { CopyButton, Icon, Layout, Photo, type Head } from "./layout.tsx";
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

const RatesNote = ({ view }: { view: RatesView }) => (
  <p class="rates-note">
    Bank of Tanzania table dated <b data-trade-date>{formatDate(view.tradeDate)}</b>. Shillings for one unit of each currency.
  </p>
);

export const RatesTable = ({ view, codes, full }: { view: RatesView; codes?: string[]; full?: boolean }) => {
  const rows = codes ? view.rates.filter((r) => codes.includes(r.code)) : view.rates;
  const counter = full && view.counter.size > 0;
  if (!rows.length) return <p class="rates-empty">The rates could not be read from the Bank of Tanzania just now. <a href={BOT_URL} rel="noopener">See them on the Bank's site</a> or ask at the counter.</p>;
  return (
    <div class="table-scroll" tabindex={0} role="region" aria-label="Exchange rates">
      <table class="rates" data-rates>
        <caption class="sr">Bank of Tanzania exchange rates in Tanzanian shillings, {formatDate(view.tradeDate)}</caption>
        <thead>
          <tr><th scope="col">Currency</th><th scope="col">Buying</th><th scope="col">Selling</th>{full && <th scope="col" class="mean">Mean</th>}
            {counter && <><th scope="col" class="ours">We buy today</th><th scope="col" class="ours">We sell today</th></>}</tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const c = view.counter.get(r.code);
            return (
              <tr data-code={r.code} data-buy={r.buy} data-sell={r.sell}>
                <th scope="row"><b>{r.code}</b> <span>{CURRENCIES[r.code]}</span></th>
                <td data-f="buy">{formatRate(r.buy)}</td><td data-f="sell">{formatRate(r.sell)}</td>{full && <td class="mean" data-f="mean">{formatRate(r.mean)}</td>}
                {counter && <><td class="ours">{c ? formatRate(c.buy) : "Ask us"}</td><td class="ours">{c ? formatRate(c.sell) : "Ask us"}</td></>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

const Converter = ({ view }: { view: RatesView }) =>
  view.rates.length ? (
    <form class="converter" data-converter hidden aria-labelledby="conv-h">
      <h2 id="conv-h">Work out an amount</h2>
      <fieldset>
        <legend>What are you bringing?</legend>
        <label><input type="radio" name="side" value="buy" checked /> Foreign money</label>
        <label><input type="radio" name="side" value="sell" /> Shillings</label>
      </fieldset>
      <div class="conv-row">
        <div><label for="conv-amount" data-amount-label>Amount you have</label><input id="conv-amount" inputmode="decimal" value="100" autocomplete="off" maxlength={14} /></div>
        <div><label for="conv-code">Foreign currency</label>
          <select id="conv-code">{view.rates.map((r) => <option value={r.code} data-buy={r.buy} data-sell={r.sell}>{r.code} {CURRENCIES[r.code]}</option>)}</select></div>
      </div>
      <output data-answer for="conv-amount conv-code"></output>
      <p class="small">An estimate at the Bank of Tanzania rate. The counter rate is the one that counts.</p>
    </form>
  ) : null;

/* Places */

const SketchSido = () => (
  <svg class="sketch" viewBox="0 0 560 300" role="img" aria-label="Sketch map: inside SIDO, the Kenny Lian and ZENA counters are in one building right next to GSM">
    <rect x="10" y="10" width="540" height="212" rx="4" class="sk-yard" /><text x="28" y="42" class="sk-area">SIDO</text>
    <rect x="40" y="66" width="190" height="126" class="sk-other" /><text x="135" y="136" class="sk-name" text-anchor="middle">GSM</text>
    <rect x="242" y="66" width="136" height="126" class="sk-ins" /><text x="310" y="124" class="sk-on-ins" text-anchor="middle">Kenny Lian</text><text x="310" y="148" class="sk-on-ins sk-sub" text-anchor="middle">Insurance</text>
    <rect x="378" y="66" width="136" height="126" class="sk-exc" /><text x="446" y="124" class="sk-on-exc" text-anchor="middle">ZENA</text><text x="446" y="148" class="sk-on-exc sk-sub" text-anchor="middle">Bureau de Change</text>
    <rect x="0" y="238" width="560" height="44" class="sk-road" /><path d="M10 260h540" class="sk-line" />
  </svg>
);
const SketchKisiwani = () => (
  <svg class="sketch" viewBox="0 0 560 300" role="img" aria-label="Sketch map: GAMBINO Bureau de Change is across the road from Mkwabi supermarket in Kisiwani industrial area">
    <text x="28" y="34" class="sk-area">Kisiwani industrial area</text>
    <rect x="150" y="50" width="260" height="82" class="sk-other" /><text x="280" y="98" class="sk-name" text-anchor="middle">Mkwabi supermarket</text>
    <rect x="0" y="146" width="560" height="44" class="sk-road" /><path d="M10 168h540" class="sk-line" />
    <rect x="190" y="204" width="180" height="84" class="sk-exc" /><text x="280" y="242" class="sk-on-exc" text-anchor="middle">GAMBINO</text><text x="280" y="266" class="sk-on-exc sk-sub" text-anchor="middle">Bureau de Change</text>
  </svg>
);
const SKETCHES: Record<string, () => unknown> = { sido: SketchSido, kisiwani: SketchKisiwani };

const Places = ({ site, locations, level = 2 }: { site: Site; locations: Location[]; level?: 2 | 3 }) => {
  const H = `h${level}` as "h2";
  return (
    <div class="places">
      {locations.map((l) => {
        const Sketch = SKETCHES[l.slug] as (() => any) | undefined;
        const phone = l.phone || site.settings.phone;
        return (
          <article class="place" id={l.slug}>
            {l.photo_id && site.media.has(l.photo_id)
              ? <Photo site={site} id={l.photo_id} sizes="(min-width: 800px) 50vw, 100vw" />
              : Sketch && <figure><Sketch /><figcaption>A sketch to help you find the door. It is not to scale.</figcaption></figure>}
            <H>{l.name}</H>
            <address>{l.place}<br />{l.directions}</address>
            {l.hours && <p class="hours"><b>Open</b><br />{l.hours.split("\n").map((h, i) => <>{i > 0 && <br />}{h}</>)}</p>}
            <p class="place-do">
              {phone && <a href={`tel:+${intlPhone(phone)}`}>Call {phone}</a>}
              {l.map_url && <a href={l.map_url} rel="noopener" target="_blank">Open in maps<span class="sr"> (opens in a new tab)</span></a>}
              <CopyButton text={`${l.name}, ${l.place}. ${l.directions}`} label="Copy address" />
            </p>
          </article>
        );
      })}
    </div>
  );
};

const PostList = ({ posts, level = 2 }: { posts: Post[]; level?: 2 | 3 }) => {
  const H = `h${level}` as "h2";
  return (
    <ul class="post-list">
      {posts.map((p) => <li><H><a href={`/advice/${p.slug}`}>{p.title}</a></H><p>{p.excerpt}</p><p class="small">Updated <time datetime={p.updated_at}>{formatDate(p.updated_at)}</time></p></li>)}
    </ul>
  );
};

/* Pages */

export const HomePage = (p: { site: Site; page: Page; view: RatesView; locations: Location[]; posts: Post[] }) => (
  <Layout site={p.site} head={pageHead(p.site, p.page, "home", [seo.website(p.site), ...seo.businesses(p.site, p.locations)])}>
    <div class="wrap hero"><h1>{p.page.title}</h1><p class="lead">{p.page.intro}</p></div>
    <div class="front">
      <section class="wall wall-ins" aria-labelledby="ins-h">
        <h2 id="ins-h" class="sign">Kenny Lian Insurance</h2>
        <p>Third party or comprehensive cover for your vehicle. Give us the plate number and we will work out a quote.</p>
        <form action="/contacts" class="plate-form">
          <input type="hidden" name="topic" value="insurance" />
          <label for="plate">Plate number</label>
          <div class="plate"><input id="plate" name="plate" autocomplete="off" autocapitalize="characters" spellcheck={false} maxlength={12} required aria-describedby="plate-hint" /></div>
          <p class="small" id="plate-hint">For example T 123 ABC</p>
          <button class="btn btn-dark">Ask for a quote</button>
        </form>
        <p><a href="/services/motor-insurance">Compare the kinds of cover</a></p>
      </section>
      <section class="wall wall-exc" aria-labelledby="exc-h">
        <h2 id="exc-h" class="sign">ZENA and GAMBINO Bureau de Change</h2>
        <RatesTable view={p.view} codes={MAIN_CODES} />
        <RatesNote view={p.view} />
        <p><a href="/services/currency-exchange">All currencies and the converter</a></p>
      </section>
    </div>
    {p.page.photo_id && p.site.media.has(p.page.photo_id) && <div class="wrap band"><Photo site={p.site} id={p.page.photo_id} sizes="(min-width: 1200px) 1140px, 100vw" /></div>}
    <section class="wrap band tasks" aria-labelledby="tasks-h">
      <h2 id="tasks-h">What did you come to do?</h2>
      <div>
        <ul>
          <li><a href="/contacts?topic=insurance">Insure or renew a vehicle</a></li>
          <li><a href="/contacts?topic=claim">Get help after an accident</a></li>
          <li><a href="/advice/check-motor-insurance-is-real">Check that a policy is real</a></li>
        </ul>
        <ul>
          <li><a href="/services/currency-exchange">See today's exchange rates</a></li>
          <li><a href="/contacts?topic=exchange">Ask about a large amount</a></li>
          <li><a href="/faq#visit">Find out which counter to visit</a></li>
        </ul>
      </div>
    </section>
    <section class="band tint"><div class="wrap"><h2>Two addresses in Kigamboni</h2><Places site={p.site} locations={p.locations} level={3} /></div></section>
    {p.posts.length > 0 && (
      <section class="wrap band split">
        <div><h2>Worth reading before you need it</h2><p><a href="/advice">All advice</a></p></div>
        <PostList posts={p.posts.slice(0, 3)} level={3} />
      </section>
    )}
    {p.page.body && <div class="wrap band"><Body text={p.page.body} /></div>}
  </Layout>
);

export const AboutPage = (p: { site: Site; page: Page; locations: Location[] }) => {
  const trail = [home, { name: "About us", path: "/about-us" }];
  return (
    <Layout site={p.site} head={pageHead(p.site, p.page, "about-us", seo.businesses(p.site, p.locations), trail)}>
      <PageTop page={p.page} trail={trail} />
      {p.page.photo_id && p.site.media.has(p.page.photo_id) && <div class="wrap"><Photo site={p.site} id={p.page.photo_id} sizes="(min-width: 1200px) 1140px, 100vw" eager /></div>}
      <div class="wrap band-s"><Body text={p.page.body} /></div>
      <section class="band tint"><div class="wrap"><h2>Where the counters are</h2><Places site={p.site} locations={p.locations} level={3} /></div></section>
    </Layout>
  );
};

export const ServicesPage = (p: { site: Site; page: Page; view: RatesView }) => {
  const trail = [home, services];
  return (
    <Layout site={p.site} head={pageHead(p.site, p.page, "services", [], trail)}>
      <PageTop page={p.page} trail={trail} />
      <section class="wrap band-s split" id="rates">
        <div>
          <h2>Currency exchange</h2>
          <p>ZENA at SIDO and GAMBINO at Kisiwani buy and sell foreign money. Use the Bank of Tanzania rates to see where the market is, then ask the counter for today's price.</p>
          <p><a class="btn" href="/services/currency-exchange">All rates and what to bring</a></p>
        </div>
        <div class="board"><RatesTable view={p.view} codes={MAIN_CODES} /><RatesNote view={p.view} /></div>
      </section>
      <section class="wrap band-s"><Converter view={p.view} /></section>
      <section class="band sun">
        <div class="wrap split">
          <div>
            <h2>Motor vehicle insurance</h2>
            <p>Kenny Lian Insurance at SIDO arranges cover for private and commercial vehicles, and helps you with the paperwork when you claim.</p>
          </div>
          <ul class="big-links">
            <li><a href="/services/motor-insurance#compare-cover">Third party and comprehensive cover compared</a></li>
            <li><a href="/contacts?topic=insurance">Ask for a quote</a></li>
            <li><a href="/advice/after-a-road-accident">What to do after an accident</a></li>
          </ul>
        </div>
      </section>
      {p.page.body && <div class="wrap band"><Body text={p.page.body} /></div>}
    </Layout>
  );
};

const COVER: [string, string, string, string][] = [
  ["Injury or death of other people", "Yes", "Yes", "Yes"],
  ["Damage to other people's property", "Usually", "Usually", "Usually"],
  ["Your own vehicle: fire and theft", "No", "Yes", "Yes"],
  ["Your own vehicle: accident damage", "No", "No", "Yes"],
];

export const MotorPage = (p: { site: Site; page: Page; faqs: Faq[]; locations: Location[] }) => {
  const trail = [home, services, { name: "Motor insurance", path: "/services/motor-insurance" }];
  const provider = seo.businesses(p.site, p.locations).find((b) => b["@type"] === "InsuranceAgency");
  return (
    <Layout site={p.site} head={pageHead(p.site, p.page, "motor-insurance", [{ "@type": "Service", serviceType: "Motor vehicle insurance", name: p.page.title, areaServed: "Kigamboni, Dar es Salaam", provider }], trail)}>
      <PageTop page={p.page} trail={trail}><p><a class="btn" href="/contacts?topic=insurance">Ask for a quote</a></p></PageTop>
      {p.page.photo_id && p.site.media.has(p.page.photo_id) && <div class="wrap"><Photo site={p.site} id={p.page.photo_id} sizes="(min-width: 1200px) 1140px, 100vw" eager /></div>}
      <section class="band sun" id="compare-cover">
        <div class="wrap">
          <h2>What each kind of cover pays for</h2>
          <div class="table-scroll" tabindex={0} role="region" aria-label="Cover comparison">
            <table class="cover">
              <thead><tr><td></td><th scope="col">Third party</th><th scope="col">Third party, fire and theft</th><th scope="col">Comprehensive</th></tr></thead>
              <tbody>{COVER.map(([what, ...cells]) => <tr><th scope="row">{what}</th>{cells.map((c, i) => <td data-label={["Third party", "Fire and theft", "Comprehensive"][i]} class={c === "No" ? "no" : "yes"}>{c}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <p class="small">A general guide. Limits, exclusions and the part you pay yourself are set out in the policy, so read it or ask us to go through it with you.</p>
        </div>
      </section>
      <div class="wrap band"><Body text={p.page.body} /></div>
      <section class="wrap band-s split"><div><h2>Insurance questions</h2><p><a href="/faq">All questions</a></p></div><FaqList faqs={p.faqs.filter((f) => f.category === "insurance").slice(0, 4)} level={3} anchors={false} /></section>
    </Layout>
  );
};

export const ExchangePage = (p: { site: Site; page: Page; view: RatesView; locations: Location[] }) => {
  const trail = [home, services, { name: "Currency exchange", path: "/services/currency-exchange" }];
  const provider = seo.businesses(p.site, p.locations).filter((b) => b["@type"] === "FinancialService");
  const specs = p.view.rates.filter((r) => MAIN_CODES.includes(r.code)).map((r) => ({
    "@type": "ExchangeRateSpecification", currency: r.code, currentExchangeRate: { "@type": "UnitPriceSpecification", price: r.mean, priceCurrency: "TZS", validFrom: r.trade_date },
  }));
  return (
    <Layout site={p.site} head={pageHead(p.site, p.page, "currency-exchange", [{ "@type": "Service", serviceType: "Currency exchange", name: p.page.title, areaServed: "Kigamboni, Dar es Salaam", provider }, ...specs], trail)}>
      <PageTop page={p.page} trail={trail} />
      {p.page.photo_id && p.site.media.has(p.page.photo_id) && <div class="wrap"><Photo site={p.site} id={p.page.photo_id} sizes="(min-width: 1200px) 1140px, 100vw" eager /></div>}
      <div class="wrap band-s rates-layout" id="rates">
        <section class="board" aria-labelledby="rates-h">
          <h2 id="rates-h">Bank of Tanzania rates</h2>
          <RatesNote view={p.view} />
          <RatesTable view={p.view} full />
          <p class="small">{p.view.checkedAt && <>Last read from the Bank on <time data-checked datetime={p.view.checkedAt}>{formatDateTime(p.view.checkedAt)}</time>, Dar es Salaam time. </>}<a href={BOT_URL} rel="noopener" target="_blank">See the source<span class="sr"> at the Bank of Tanzania (opens in a new tab)</span></a></p>
        </section>
        <aside><Converter view={p.view} /></aside>
      </div>
      <div class="wrap band"><Body text={p.page.body} /></div>
      <section class="band tint"><div class="wrap"><h2>Where to change money</h2><Places site={p.site} locations={p.locations.filter((l) => l.business !== "insurance")} level={3} /></div></section>
    </Layout>
  );
};

export const TOPICS = { insurance: "Insure or renew a vehicle", claim: "Help after an accident", exchange: "Changing money", other: "Something else" } as const;
export type FormValues = { topic?: string; name?: string; phone?: string; email?: string; plate?: string; message?: string };

const Field = ({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: Child }) => (
  <div class="field"><label for={id}>{label}</label>{hint && <p class="small" id={`${id}-hint`}>{hint}</p>}{children}{error && <p class="error" id={`${id}-err`}>{error}</p>}</div>
);

export const ContactPage = (p: { site: Site; page: Page; locations: Location[]; values: FormValues; errors: Record<string, string>; sent: boolean }) => {
  const trail = [home, { name: "Contacts", path: "/contacts" }];
  const { values: v, errors: e } = p;
  const s = p.site.settings;
  const a = (k: string, hint = false) => ({ "aria-invalid": e[k] ? "true" : undefined, "aria-describedby": [hint && `${k}-hint`, e[k] && `${k}-err`].filter(Boolean).join(" ") || undefined });
  return (
    <Layout site={p.site} head={{ ...pageHead(p.site, p.page, "contacts", seo.businesses(p.site, p.locations), trail), canonical: "/contacts" }}>
      <PageTop page={p.page} trail={trail} />
      {(s.phone || s.whatsapp || s.email) && (
        <ul class="wrap ways">
          {s.phone && <li><span>Phone</span><a href={`tel:+${intlPhone(s.phone)}`}>{s.phone}</a><CopyButton text={s.phone} label="Copy" /></li>}
          {s.whatsapp && <li><span>WhatsApp</span><a href={`https://wa.me/${intlPhone(s.whatsapp)}`} rel="noopener">{s.whatsapp}</a><CopyButton text={s.whatsapp} label="Copy" /></li>}
          {s.email && <li><span>Email</span><a href={`mailto:${s.email}`}>{s.email}</a><CopyButton text={s.email} label="Copy" /></li>}
        </ul>
      )}
      <div class="wrap band-s contact-grid">
        <section id="message" aria-labelledby="msg-h">
          {p.sent ? (
            <div class="sent" role="status"><h2 id="msg-h">Your message has been sent</h2>
              <p>We will reply using the phone number or email you gave. Sending a message does not start any insurance cover.</p>
              <p><a href="/contacts#message">Send another message</a></p></div>
          ) : (
            <>
              <h2 id="msg-h">Send a message</h2>
              {Object.keys(e).length > 0 && <p class="error-top" role="alert">{e.form ?? "Your message was not sent. Check the fields marked below."}</p>}
              <form method="post" action="/contacts#message" class="form" novalidate>
                <Field id="topic" label="What is it about?"><select id="topic" name="topic">{Object.entries(TOPICS).map(([k, label]) => <option value={k} selected={v.topic === k}>{label}</option>)}</select></Field>
                <Field id="name" label="Your name" error={e.name}><input id="name" name="name" autocomplete="name" value={v.name} required maxlength={100} {...a("name")} /></Field>
                <div class="two">
                  <Field id="phone" label="Phone number" error={e.phone}><input id="phone" name="phone" type="tel" autocomplete="tel" value={v.phone} maxlength={30} {...a("phone")} /></Field>
                  <Field id="email" label="Email" error={e.email}><input id="email" name="email" type="email" autocomplete="email" value={v.email} maxlength={254} {...a("email")} /></Field>
                </div>
                <p class="small">Give a phone number, an email, or both.</p>
                <div data-plate-field><Field id="plate" label="Plate number, if this is about a vehicle" hint="For example T 123 ABC"><input id="plate" name="plate" autocomplete="off" autocapitalize="characters" value={v.plate} maxlength={12} {...a("plate", true)} /></Field></div>
                <Field id="msg" label="Message" error={e.message}><textarea id="msg" name="message" rows={6} required maxlength={3000} aria-invalid={e.message ? "true" : undefined} aria-describedby={e.message ? "msg-err" : undefined}>{v.message}</textarea></Field>
                <label class="trap" aria-hidden="true">Leave this empty <input name="website" tabindex={-1} autocomplete="off" /></label>
                <input type="hidden" name="source" data-source />
                <p class="small">We use what you write only to answer you. Do not send ID copies or card numbers. <a href="/privacy-policy">Privacy policy</a></p>
                <button class="btn">Send message</button>
              </form>
            </>
          )}
        </section>
        <section aria-labelledby="places-h" class="stack"><h2 id="places-h">Directions</h2><Places site={p.site} locations={p.locations} level={3} /></section>
      </div>
      {p.page.body && <div class="wrap band"><Body text={p.page.body} /></div>}
    </Layout>
  );
};

const FaqList = ({ faqs, level, anchors = true }: { faqs: Faq[]; level: 2 | 3; anchors?: boolean }) => {
  const H = `h${level}` as "h3";
  return <div class="faqs">{faqs.map((f) => <details id={anchors ? `q${f.id}` : undefined}><summary><H>{f.question}</H></summary><Body text={f.answer} /></details>)}</div>;
};

export const FAQ_GROUPS: Record<string, string> = { insurance: "Motor insurance", exchange: "Changing money", visit: "Visiting us" };

export const FaqPage = (p: { site: Site; page: Page; faqs: Faq[] }) => {
  const trail = [home, { name: "FAQ", path: "/faq" }];
  return (
    <Layout site={p.site} head={pageHead(p.site, p.page, "faq", p.faqs.length ? [seo.faqPage(p.faqs)] : [], trail)}>
      <PageTop page={p.page} trail={trail}><p><button type="button" class="btn" data-open-all hidden>Open all answers</button></p></PageTop>
      {Object.entries(FAQ_GROUPS).map(([key, label]) => {
        const group = p.faqs.filter((f) => f.category === key);
        return group.length ? <section class="wrap band-s split" id={key}><h2>{label}</h2><FaqList faqs={group} level={3} /></section> : null;
      })}
      <div class="wrap band"><Body text={p.page.body} /><p>Something else? <a href="/contacts">Send us your question</a>.</p></div>
    </Layout>
  );
};

export const AdvicePage = (p: { site: Site; page: Page; posts: Post[] }) => {
  const trail = [home, { name: "Advice", path: "/advice" }];
  return (
    <Layout site={p.site} head={pageHead(p.site, p.page, "advice", [], trail)}>
      <PageTop page={p.page} trail={trail} />
      <div class="wrap band-s">{p.posts.length ? <PostList posts={p.posts} /> : <p>No guides have been published yet. <a href="/faq">See the FAQ</a>.</p>}<Body text={p.page.body} /></div>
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
          <div class="share"><h2>Share this guide</h2>
            <p><a href={`https://wa.me/?text=${encodeURIComponent(`${post.title} ${utm("whatsapp")}`)}`} rel="noopener">WhatsApp</a>
              <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(utm("facebook"))}`} rel="noopener">Facebook</a>
              <CopyButton text={utm("copied_link")} label="Copy link" /></p></div>
        </div>
      </article>
      {p.others.length > 0 && <section class="wrap band split"><h2>More advice</h2><PostList posts={p.others} level={3} /></section>}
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
export const SearchPage = (p: { site: Site; q: string; hits: Hit[] }) => (
  <Layout site={p.site} head={{ title: p.q ? `Search results for "${p.q}" | Kenny Lian & ZENA` : "Search this site | Kenny Lian & ZENA", description: "Search the Kenny Lian Insurance and ZENA Bureau de Change website for insurance help, exchange rates, guides and directions.", noindex: true, canonical: "/search" }}>
    <PageTop page={{ title: "Search", intro: "" }} trail={[home, { name: "Search", path: "/search" }]}>
      <form action="/search" role="search" class="search-form"><label for="q">What are you looking for?</label><div class="joined"><input id="q" name="q" type="search" value={p.q} maxlength={80} required /><button class="btn">Search</button></div></form>
    </PageTop>
    <div class="wrap band-s">
      {p.q && <p role="status">{p.hits.length === 0 ? `Nothing matches "${p.q}". Try one word, such as "theft" or "dollar", or ` : `${p.hits.length} ${p.hits.length === 1 ? "result" : "results"} for "${p.q}"`}{p.hits.length === 0 && <a href="/contacts">ask us</a>}{p.hits.length === 0 && "."}</p>}
      <ul class="post-list">{p.hits.map((h) => <li><h2><a href={h.path}>{h.title}</a></h2><p>{h.text}</p><p class="small">{h.kind}</p></li>)}</ul>
    </div>
  </Layout>
);

export const MessagePage = (p: { site: Site; title: string; text: string; metaTitle: string; children?: Child }) => (
  <Layout site={p.site} head={{ title: p.metaTitle, description: p.text, noindex: true, canonical: null }}>
    <div class="wrap page-top message"><h1>{p.title}</h1><p class="lead">{p.text}</p>{p.children}</div>
  </Layout>
);

export const NotFoundPage = ({ site }: { site: Site }) => (
  <Layout site={site} head={{ title: "Page not found | Kenny Lian & ZENA", description: "There is no page at this address. Search the site or use one of the links to continue.", noindex: true, canonical: null }}>
    <div class="wrap page-top message lost">
      <div>
        <h1>There is no page at this address</h1>
        <p class="lead">The link may be old or mistyped. Search for what you need, or pick one of these.</p>
        <form action="/search" role="search" class="search-form"><label for="q">Search the site</label><div class="joined"><input id="q" name="q" type="search" maxlength={80} required /><button class="btn">Search</button></div></form>
        <ul class="big-links">
          <li><a href="/services/currency-exchange">Today's exchange rates</a></li><li><a href="/services/motor-insurance">Motor insurance</a></li>
          <li><a href="/contacts">Contacts and directions</a></li><li><a href="/">Home page</a></li>
        </ul>
      </div>
      <p class="plate plate-404" aria-hidden="true">T 404 KGB</p>
    </div>
  </Layout>
);

import { raw } from "hono/html";
import type { Child } from "hono/jsx";
import type { Site } from "../types.ts";
import type { TextKey } from "../texts.ts";
import { intlPhone } from "../util.ts";
import { jsonLd } from "../seo.ts";

const PATHS = {
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5 12 4.500 4.500",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6L6 18",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400",
  moon: "M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500Z",
  up: "M12 19V5M6 11l6-6 6 6",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  eye: "M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12ZM12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5Z",
  home: "M4 11l8-7 8 7v9h-5.500v-6h-5v6H4z",
  swap: "M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4",
  car: "M5 11l1.800-5h10.400L19 11M3.500 11h17v6.500h-17zM6 17.500V20M18 17.500V20M7 14.200h1.500M15.500 14.200H17",
  help: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM9.500 9.500a2.500 2.500 0 1 1 3.600 2.200c-.8.400-1.100.9-1.100 1.800M12 16.500v.2",
  chat: "M4 5h16v11.500h-8.500L7 20v-3.500H4z",
  app: "M12 4v10M8 10.500l4 4 4-4M5 19.500h14",
};
export const Icon = ({ name }: { name: keyof typeof PATHS }) => (
  <svg class={`icon icon-${name}`} viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d={PATHS[name]} /></svg>
);

export const CopyButton = ({ text, label }: { text: string; label: string }) => (
  <button type="button" class="copy" data-copy={text} hidden><Icon name="copy" /><span>{label}</span></button>
);

export const Photo = ({ site, id, sizes, eager }: { site: Site; id: string | null; sizes: string; eager?: boolean }) => {
  const m = id ? site.media.get(id) : undefined;
  if (!m) return null;
  return (
    <img class="photo" src={`/media/${m.id}`} srcset={`/media/${m.id}?size=small ${Math.min(800, m.width)}w, /media/${m.id} ${m.width}w`} sizes={sizes}
      width={m.width} height={m.height} alt={m.alt} loading={eager ? "eager" : "lazy"} decoding="async" />
  );
};

/** One link typed by an editor as "Words | address". */
export const TextLink = ({ site, k, class: cls }: { site: Site; k: TextKey; class?: string }) => {
  const l = site.t.links(k)[0];
  return l ? <a class={cls} href={l.href}>{l.label}</a> : null;
};

const Logo = ({ site }: { site: Site }) => {
  const own = site.settings.logo_id ? site.media.get(site.settings.logo_id) : undefined;
  return own ? <img class="logo" src={`/media/${own.id}?size=small`} alt="" width={own.width} height={own.height} /> : (
    <svg class="logo" viewBox="0 0 64 64" width="44" height="44" aria-hidden="true" focusable="false">
      <rect width="64" height="64" rx="15" class="logo-tile" />
      <path d="M11 16h12a7.700 7.700 0 0 1 4.900 13.650L25.800 32l2.100 1.700A8.300 8.300 0 0 1 23.600 48H11zM18 22.300v6h4.400a3 3 0 0 0 0-6zM18 35.200v6.500h5a3.250 3.250 0 0 0 0-6.500z" fill="#fff" fill-rule="evenodd" />
      <path d="M43.500 16H54L41 32l13 16H43.500l-13-16z" fill="#f7c41c" />
    </svg>
  );
};

export type Head = {
  title: string; description: string; image?: string; imageAlt?: string; type?: "website" | "article";
  canonical?: string | null; noindex?: boolean; graph?: Record<string, unknown>[]; published?: string; modified?: string;
};

export const SearchForm = ({ site, id, value, autofill }: { site: Site; id: string; value?: string; autofill?: string }) => (
  <form action="/search" role="search" class="search-form"><label for={id}>{site.t("search.label")}</label>
    <div class="joined"><input id={id} name="q" type="search" value={value} autocomplete={autofill} maxlength={80} required /><button class="btn">{site.t("search.button")}</button></div></form>
);

export const Layout = ({ site, head, children }: { site: Site; head: Head; children: Child }) => {
  const { settings: s, base, path, version: v, t } = site;
  const canonical = head.canonical === null ? null : base + (head.canonical ?? path);
  const image = head.image?.startsWith("/") ? base + head.image : base + "/og/home.jpg";
  const whatsapp = s.whatsapp ? `https://wa.me/${intlPhone(s.whatsapp)}` : null;
  const direct = !!(whatsapp || s.phone);
  const here = (href: string) => (path === href || (href !== "/" && path.startsWith(href + "/")) ? "page" : undefined);
  const socials = ["facebook", "instagram", "tiktok"].filter((k) => s[k]);
  const Contact = ({ class: cls }: { class?: string }) => direct
    ? <button type="button" class={cls} popovertarget="reach"><Icon name="chat" /><span>{t("tabs.contact")}</span></button>
    : <a class={cls} href="/contacts#message"><Icon name="chat" /><span>{t("tabs.contact")}</span></a>;
  return (
    <>
      {raw("<!doctype html>")}
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
          <title>{head.title}</title>
          <meta name="description" content={head.description} />
          {(head.noindex || site.noindex) && <meta name="robots" content="noindex" />}
          {canonical && <link rel="canonical" href={canonical} />}
          {s.google_verification && <meta name="google-site-verification" content={s.google_verification} />}
          {s.bing_verification && <meta name="msvalidate.01" content={s.bing_verification} />}
          <meta property="og:site_name" content={t("brand.name")} />
          <meta property="og:type" content={head.type ?? "website"} />
          <meta property="og:title" content={head.title} />
          <meta property="og:description" content={head.description} />
          {canonical && <meta property="og:url" content={canonical} />}
          <meta property="og:image" content={image} />
          <meta property="og:image:alt" content={head.imageAlt ?? head.title} />
          <meta property="og:locale" content="en_GB" />
          <meta name="twitter:card" content="summary_large_image" />
          {head.published && <meta property="article:published_time" content={head.published} />}
          {head.modified && <meta property="article:modified_time" content={head.modified} />}
          <meta name="theme-color" content="#06363d" />
          <meta name="apple-mobile-web-app-title" content={t("brand.name")} />
          <meta name="apple-mobile-web-app-status-bar-style" content="default" />
          <link rel="icon" href="/favicon.ico" sizes="32x32" />
          <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
          <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
          <link rel="manifest" href="/site.webmanifest" />
          <link rel="preload" href="/fonts/figtree.woff2" as="font" type="font/woff2" crossorigin="" />
          <script src={`/assets/theme.js?v=${v}`}></script>
          <link rel="stylesheet" href={`/assets/site.css?v=${v}`} />
          <script src={`/assets/site.js?v=${v}`} defer></script>
          {head.graph && <script type="application/ld+json">{raw(jsonLd(head.graph))}</script>}
        </head>
        <body>
          <a class="skip" href="#main">Skip to content</a>
          <header class="top" id="top">
            <div class="wrap top-row">
              <a class="brand" href="/"><Logo site={site} /><span class="brand-words"><b>{t("brand.name")}</b><span>{t("brand.tagline")}</span></span><span class="sr">, home page</span></a>
              <nav id="menu" popover="auto" aria-label="Main">
                <ul>{t.links("menu.links").map((l) => <li><a href={l.href} aria-current={here(l.href)}>{l.label}</a></li>)}</ul>
              </nav>
              <div class="tools">
                <a class="tool" href="/search" data-open-search aria-label="Search the site"><Icon name="search" /></a>
                <button class="tool" type="button" data-theme-toggle aria-label="Use dark display" hidden><Icon name="moon" /><Icon name="sun" /></button>
                <TextLink site={site} k="menu.button" class="btn btn-sun top-cta" />
                <button class="tool menu-button" type="button" popovertarget="menu" aria-label="Menu"><Icon name="menu" /><Icon name="close" /></button>
              </div>
            </div>
          </header>
          <p class="offline" data-offline role="status" hidden>{t("app.offline")}</p>

          <main id="main" tabindex={-1}>{children}</main>

          <footer class="foot">
            <div class="wrap foot-grid">
              <section aria-labelledby="news-h" class="news">
                <h2 id="news-h">{t("news.title")}</h2>
                <p>{t("news.text")}</p>
                <form method="post" action="/newsletter" class="news-form">
                  <label for="news-email">{t("news.label")}</label>
                  <div class="joined"><input id="news-email" name="email" type="email" autocomplete="email" required maxlength={254} /><button class="btn btn-sun">{t("news.button")}</button></div>
                  <label class="trap" aria-hidden="true">Leave this empty <input name="website" tabindex={-1} autocomplete="off" /></label>
                  <input type="hidden" name="source" data-source />
                </form>
              </section>
              {(["one", "two", "three"] as const).map((n) => (
                <nav aria-labelledby={`foot-${n}`} class="foot-links">
                  <h2 id={`foot-${n}`}>{t(`footer.${n}_title`)}</h2>
                  <ul>
                    {t.links(`footer.${n}`).map((l) => <li><a href={l.href}>{l.label}</a></li>)}
                    {n === "three" && <li><button type="button" class="linkish" data-cookie-open hidden>{t("cookie.change")}</button></li>}
                    {n === "two" && socials.map((k) => <li><a href={s[k]} rel="noopener me">{k === "tiktok" ? "TikTok" : k[0].toUpperCase() + k.slice(1)}</a></li>)}
                  </ul>
                </nav>
              ))}
            </div>
            <div class="wrap foot-end">
              <div>
                <p>{t("footer.end", { year: new Date().getFullYear() })}</p>
                {(s.insurance_licence || s.exchange_licence) && (
                  <p>{[s.insurance_licence && `Insurance registration: ${s.insurance_licence}.`, s.exchange_licence && `Bureau de change licence: ${s.exchange_licence}.`].filter(Boolean).join(" ")}</p>
                )}
              </div>
              <div class="install"><button type="button" class="btn btn-ghost" data-install hidden><Icon name="app" /> {t("app.install")}</button><p data-install-ios hidden>{t("app.ios")}</p></div>
            </div>
          </footer>

          <aside class="dock" aria-label="Help and contact">
            <a class="dock-up" href="#top" data-to-top aria-label="Back to top" hidden><Icon name="up" /></a>
            <button type="button" class="dock-wide" popovertarget="help"><Icon name="help" /><span>{t("tabs.help")}</span></button>
            <Contact class="dock-wide dock-main" />
          </aside>
          <nav class="tabs" aria-label="Quick links">
            <a href="/" aria-current={path === "/" ? "page" : undefined}><Icon name="home" /><span>{t("tabs.home")}</span></a>
            <a href="/services/currency-exchange" aria-current={here("/services/currency-exchange")}><Icon name="swap" /><span>{t("tabs.rates")}</span></a>
            <a href="/services/motor-insurance" aria-current={here("/services/motor-insurance")}><Icon name="car" /><span>{t("tabs.insure")}</span></a>
            <button type="button" popovertarget="help"><Icon name="help" /><span>{t("tabs.help")}</span></button>
            <Contact />
          </nav>

          <div id="help" popover="auto" class="pop" role="dialog" aria-labelledby="help-h">
            <h2 id="help-h">{t("help.title")}</h2>
            <form action="/search" role="search" class="joined" aria-label="Help search"><input name="q" type="search" aria-label={t("search.label")} required maxlength={80} /><button class="btn">{t("search.button")}</button></form>
            <ul>{site.helpFaqs.map((f) => <li><a href={`/faq#q${f.id}`}>{f.question}</a></li>)}</ul>
            <p><a href="/faq">{t("faq.all")}</a></p>
            <button type="button" class="pop-close" popovertarget="help" popovertargetaction="hide" aria-label="Close help"><Icon name="close" /></button>
          </div>
          {direct && (
            <div id="reach" popover="auto" class="pop" role="dialog" aria-labelledby="reach-h">
              <h2 id="reach-h">{t("help.contact_title")}</h2>
              <ul>
                {whatsapp && <li><a href={whatsapp} rel="noopener">WhatsApp: {s.whatsapp}</a></li>}
                {s.phone && <li><a href={`tel:+${intlPhone(s.phone)}`}>{t("place.call")} {s.phone}</a></li>}
                {s.email && <li><a href={`mailto:${s.email}`}>Email {s.email}</a></li>}
                <li><a href="/contacts#message">{t("help.form")}</a></li>
              </ul>
              <button type="button" class="pop-close" popovertarget="reach" popovertargetaction="hide" aria-label="Close contact options"><Icon name="close" /></button>
            </div>
          )}

          <dialog class="search-box" data-search data-none={t("search.none")} aria-label="Quick search">
            <SearchForm site={site} id="quick-q" autofill="off" />
            <div data-results aria-live="polite"></div>
            <button type="button" class="pop-close" data-close aria-label="Close search"><Icon name="close" /></button>
          </dialog>

          <section class="cookie" data-cookie aria-label="Cookie choice" hidden>
            <p>{t("cookie.text")} <a href="/privacy-policy">Privacy policy</a></p>
            <div><button type="button" class="btn btn-plain" data-choice="allow">{t("cookie.yes")}</button><button type="button" class="btn btn-plain" data-choice="no">{t("cookie.no")}</button></div>
          </section>
          <p class="toast" role="status" data-toast></p>
        </body>
      </html>
    </>
  );
};

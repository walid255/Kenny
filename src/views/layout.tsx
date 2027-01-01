import { raw } from "hono/html";
import type { Child } from "hono/jsx";
import type { Site } from "../types.ts";
import { intlPhone } from "../util.ts";
import { jsonLd, SITE_NAME } from "../seo.ts";

const PATHS = {
  search: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Zm4.7 11.2L20 20",
  menu: "M3 6h18M3 12h18M3 18h18",
  close: "M5 5l14 14M19 5L5 19",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2",
  moon: "M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z",
  up: "M12 20V5M5 12l7-7 7 7",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  eye: "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
};
export const Icon = ({ name }: { name: keyof typeof PATHS }) => (
  <svg class={`icon icon-${name}`} viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d={PATHS[name]} /></svg>
);

export const NAV = [
  ["/", "Home"], ["/about-us", "About us"], ["/services", "Services"], ["/advice", "Advice"], ["/faq", "FAQ"], ["/contacts", "Contacts"],
] as const;

export const CopyButton = ({ text, label }: { text: string; label: string }) => (
  <button type="button" class="copy" data-copy={text} hidden><Icon name="copy" /><span data-copy-label>{label}</span></button>
);

export const Photo = ({ site, id, sizes, eager }: { site: Site; id: string | null; sizes: string; eager?: boolean }) => {
  const m = id ? site.media.get(id) : undefined;
  if (!m) return null;
  return (
    <img src={`/media/${m.id}`} srcset={`/media/${m.id}?size=small 800w, /media/${m.id} ${m.width}w`} sizes={sizes}
      width={m.width} height={m.height} alt={m.alt} loading={eager ? "eager" : "lazy"} decoding="async" />
  );
};

const Mark = () => (
  <svg class="mark" viewBox="0 0 48 48" width="44" height="44" aria-hidden="true" focusable="false">
    <rect width="48" height="48" rx="5" class="mark-left" /><path d="M29 0h14a5 5 0 0 1 5 5v38a5 5 0 0 1-5 5H29z" class="mark-right" />
    <path d="M6 12h5.4v9.3L18.600 12H25l-8.200 10.300L25.500 36H19.200l-6-9.700-1.800 2.200V36H6z" class="mark-k" />
    <path d="M33.500 14.500h10v3.600L37.700 29.500h5.800v4H33v-3.600l5.800-11.400h-5.300z" class="mark-z" />
  </svg>
);

export type Head = {
  title: string; description: string; image?: string; imageAlt?: string; type?: "website" | "article";
  canonical?: string | null; noindex?: boolean; graph?: Record<string, unknown>[]; published?: string; modified?: string;
};

export const Layout = ({ site, head, children }: { site: Site; head: Head; children: Child }) => {
  const { settings: s, base, path, version: v } = site;
  const canonical = head.canonical === null ? null : base + (head.canonical ?? path);
  const image = head.image?.startsWith("/") ? base + head.image : base + "/og/home.jpg";
  const whatsapp = s.whatsapp ? `https://wa.me/${intlPhone(s.whatsapp)}` : null;
  return (
    <>
      {raw("<!doctype html>")}
      <html lang="en" data-page={path}>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>{head.title}</title>
          <meta name="description" content={head.description} />
          {(head.noindex || site.noindex) && <meta name="robots" content="noindex" />}
          {canonical && <link rel="canonical" href={canonical} />}
          {s.google_verification && <meta name="google-site-verification" content={s.google_verification} />}
          {s.bing_verification && <meta name="msvalidate.01" content={s.bing_verification} />}
          <meta property="og:site_name" content={SITE_NAME} />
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
          <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)" />
          <meta name="theme-color" content="#06242b" media="(prefers-color-scheme: dark)" />
          <link rel="icon" href="/favicon.ico" sizes="32x32" />
          <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
          <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
          <link rel="manifest" href="/site.webmanifest" />
          <link rel="preload" href="/fonts/barlow-semi-condensed-latin-700.woff2" as="font" type="font/woff2" crossorigin="" />
          <link rel="preload" href="/fonts/barlow-latin-400.woff2" as="font" type="font/woff2" crossorigin="" />
          <script src={`/assets/theme.js?v=${v}`}></script>
          <link rel="stylesheet" href={`/assets/site.css?v=${v}`} />
          <script src={`/assets/site.js?v=${v}`} defer></script>
          {head.graph && <script type="application/ld+json">{raw(jsonLd(head.graph))}</script>}
        </head>
        <body>
          <a class="skip" href="#main">Skip to content</a>
          <header class="top" id="top">
            <div class="wrap top-row">
              <a class="brand" href="/">
                <Mark /><span class="brand-words"><b>Kenny Lian Insurance</b><span>ZENA and GAMBINO Bureau de Change</span></span><span class="sr">, home page</span>
              </a>
              <nav id="menu" popover="auto" aria-label="Main">
                <ul>
                  {NAV.map(([href, label]) => (
                    <li><a href={href} aria-current={path === href || (href !== "/" && path.startsWith(href + "/")) ? "page" : undefined}>{label}</a></li>
                  ))}
                </ul>
              </nav>
              <div class="tools">
                <a class="tool" href="/search" data-open-search aria-label="Search the site"><Icon name="search" /></a>
                <button class="tool" type="button" data-theme-toggle aria-label="Use dark display" hidden><Icon name="moon" /><Icon name="sun" /></button>
                <button class="tool menu-button" type="button" popovertarget="menu" aria-label="Menu"><Icon name="menu" /><Icon name="close" /></button>
              </div>
            </div>
          </header>

          <main id="main" tabindex={-1}>{children}</main>

          <footer class="foot">
            <div class="wrap foot-grid">
              <section aria-labelledby="news-h" class="news">
                <h2 id="news-h">Get our newsletter by email</h2>
                <p>Advice on motor insurance and changing money, and news from the three counters. Unsubscribe at any time.</p>
                <form method="post" action="/newsletter" class="news-form">
                  <label for="news-email">Email address</label>
                  <div class="joined"><input id="news-email" name="email" type="email" autocomplete="email" required maxlength={254} /><button class="btn">Subscribe</button></div>
                  <label class="trap" aria-hidden="true">Leave this empty <input name="website" tabindex={-1} autocomplete="off" /></label>
                  <input type="hidden" name="source" data-source />
                </form>
              </section>
              <nav aria-label="Services" class="foot-links">
                <h2>Services</h2>
                <ul>
                  <li><a href="/services/motor-insurance">Motor insurance</a></li>
                  <li><a href="/services/currency-exchange">Currency exchange</a></li>
                  <li><a href="/services/currency-exchange#rates">Today's rates</a></li>
                  <li><a href="/contacts?topic=insurance">Ask for a quote</a></li>
                </ul>
              </nav>
              <nav aria-label="More pages" class="foot-links">
                <h2>This site</h2>
                <ul>
                  <li><a href="/about-us">About us</a></li>
                  <li><a href="/advice">Advice</a></li>
                  <li><a href="/faq">FAQ</a></li>
                  <li><a href="/contacts">Contacts</a></li>
                  <li><a href="/search">Search</a></li>
                </ul>
              </nav>
              <nav aria-label="Legal" class="foot-links">
                <h2>Legal</h2>
                <ul>
                  <li><a href="/privacy-policy">Privacy policy</a></li>
                  <li><a href="/terms-of-service">Terms of service</a></li>
                  <li><button type="button" class="linkish" data-cookie-open hidden>Cookie choice</button></li>
                </ul>
                {["facebook", "instagram", "tiktok"].some((k) => s[k]) && (
                  <ul class="social">{["facebook", "instagram", "tiktok"].filter((k) => s[k]).map((k) => <li><a href={s[k]} rel="noopener me">{k[0].toUpperCase() + k.slice(1)}</a></li>)}</ul>
                )}
              </nav>
            </div>
            <div class="wrap foot-end">
              <p>© {new Date().getFullYear()} Kenny Lian Insurance, ZENA Bureau de Change and GAMBINO Bureau de Change, Kigamboni, Dar es Salaam.</p>
              {(s.insurance_licence || s.exchange_licence) && (
                <p>{[s.insurance_licence && `Insurance registration: ${s.insurance_licence}.`, s.exchange_licence && `Bureau de change licence: ${s.exchange_licence}.`].filter(Boolean).join(" ")}</p>
              )}
            </div>
          </footer>

          <aside class="dock" aria-label="Help and contact">
            <a class="dock-up" href="#top" data-to-top aria-label="Back to top" hidden><Icon name="up" /></a>
            <div class="dock-pair">
              <button type="button" popovertarget="help">Help</button>
              {whatsapp || s.phone
                ? <button type="button" class="dock-main" popovertarget="reach">Contact us</button>
                : <a class="dock-main" href="/contacts#message">Contact us</a>}
            </div>
          </aside>
          <div id="help" popover="auto" class="pop" role="dialog" aria-labelledby="help-h">
            <h2 id="help-h">What do you need help with?</h2>
            <form action="/search" role="search" class="joined"><input name="q" type="search" aria-label="Search the site" required maxlength={80} /><button class="btn">Search</button></form>
            <ul>{site.helpFaqs.map((f) => <li><a href={`/faq#q${f.id}`}>{f.question}</a></li>)}</ul>
            <p><a href="/faq">All questions</a></p>
            <button type="button" class="pop-close" popovertarget="help" popovertargetaction="hide" aria-label="Close help"><Icon name="close" /></button>
          </div>
          {(whatsapp || s.phone) && (
            <div id="reach" popover="auto" class="pop" role="dialog" aria-labelledby="reach-h">
              <h2 id="reach-h">Contact us</h2>
              <ul>
                {whatsapp && <li><a href={whatsapp} rel="noopener">Chat on WhatsApp</a></li>}
                {s.phone && <li><a href={`tel:+${intlPhone(s.phone)}`}>Call {s.phone}</a></li>}
                {s.email && <li><a href={`mailto:${s.email}`}>Email {s.email}</a></li>}
                <li><a href="/contacts#message">Send a message here</a></li>
              </ul>
              <button type="button" class="pop-close" popovertarget="reach" popovertargetaction="hide" aria-label="Close contact options"><Icon name="close" /></button>
            </div>
          )}

          <dialog class="search-box" data-search aria-label="Search the site">
            <form action="/search" role="search">
              <label for="quick-q">Search the site</label>
              <div class="joined"><input id="quick-q" name="q" type="search" autocomplete="off" maxlength={80} /><button class="btn">Search</button></div>
            </form>
            <div data-results aria-live="polite"></div>
            <button type="button" class="pop-close" data-close aria-label="Close search"><Icon name="close" /></button>
          </dialog>

          <section class="cookie" data-cookie aria-label="Cookie choice" hidden>
            <p>May we remember which link or advert brought you here? Nothing else is tracked. <a href="/privacy-policy">Privacy policy</a></p>
            <div><button type="button" class="btn" data-choice="allow">Allow</button><button type="button" class="btn" data-choice="no">No thanks</button></div>
          </section>
          <p class="toast" role="status" data-toast></p>
        </body>
      </html>
    </>
  );
};

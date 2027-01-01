import type { Faq, Location, Post, Site } from "./types.ts";
import { intlPhone, plainText } from "./util.ts";

type Json = Record<string, unknown>;

/** JSON for a script tag. "<" is escaped so that no content can close the tag early. */
export const jsonLd = (graph: Json[]) =>
  JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");

const DAYS: Record<string, string> = { mon: "Mo", tue: "Tu", wed: "We", thu: "Th", fri: "Fr", sat: "Sa", sun: "Su" };

/** Turns lines like "Mon to Fri 08:00 to 17:00" into schema.org hours. Lines it cannot read are skipped. */
export function openingHours(text: string): string[] {
  return text.split("\n").flatMap((line) => {
    const m = line.toLowerCase().match(/^\s*(mon|tue|wed|thu|fri|sat|sun)[a-z]*(?:\s*(?:-|to)\s*(mon|tue|wed|thu|fri|sat|sun)[a-z]*)?\W+(\d{1,2}:\d{2})\s*(?:-|to)\s*(\d{1,2}:\d{2})\s*$/);
    if (!m) return [];
    const time = (t: string) => t.padStart(5, "0");
    return [`${DAYS[m[1]]}${m[2] ? `-${DAYS[m[2]]}` : ""} ${time(m[3])}-${time(m[4])}`];
  });
}

const place = (l: Location) => ({
  "@type": "PostalAddress", streetAddress: `${l.place.split(",")[0]}. ${l.directions}`.slice(0, 200),
  addressLocality: "Kigamboni", addressRegion: "Dar es Salaam", addressCountry: "TZ",
});

const sameAs = (site: Site) => ["facebook", "instagram", "tiktok"].map((k) => site.settings[k]).filter(Boolean);

/** One entry per business, because search engines list the insurance office and each bureau separately. */
export function businesses(site: Site, locations: Location[]): Json[] {
  const { base, settings } = site;
  const parent = { "@id": `${base}/#organization` };
  return locations.flatMap((l) => {
    const phone = l.phone || settings.phone;
    const hours = openingHours(l.hours);
    const shared: Json = {
      parentOrganization: parent, address: place(l), url: `${base}/contacts#${l.slug}`, areaServed: "Kigamboni, Dar es Salaam",
      image: l.photo_id ? `${base}/media/${l.photo_id}` : `${base}/og/contacts.jpg`,
      ...(phone ? { telephone: `+${intlPhone(phone)}` } : {}), ...(settings.email ? { email: settings.email } : {}),
      ...(hours.length ? { openingHours: hours } : {}), ...(l.map_url ? { hasMap: l.map_url } : {}),
      ...(sameAs(site).length ? { sameAs: sameAs(site) } : {}),
    };
    const exchange = { "@type": "FinancialService", currenciesAccepted: "TZS, USD, EUR, GBP, KES", ...shared };
    if (l.business === "insurance") return [{ "@type": "InsuranceAgency", "@id": `${base}/#${l.slug}-insurance`, name: l.name, ...shared }];
    if (l.business === "exchange") return [{ "@id": `${base}/#${l.slug}-exchange`, name: l.name, ...exchange }];
    const [insurance, bureau] = l.name.split(" and ");
    return [
      { "@type": "InsuranceAgency", "@id": `${base}/#${l.slug}-insurance`, name: insurance, ...shared },
      { "@id": `${base}/#${l.slug}-exchange`, name: bureau ?? l.name, ...exchange },
    ];
  });
}

export const organization = (site: Site): Json => ({
  "@type": "Organization", "@id": `${site.base}/#organization`, name: site.t("brand.name"), url: `${site.base}/`, description: site.t("brand.description"),
  logo: site.settings.logo_id ? `${site.base}/media/${site.settings.logo_id}` : `${site.base}/icon-512.png`,
  ...(sameAs(site).length ? { sameAs: sameAs(site) } : {}),
});

export const website = (site: Site): Json => ({
  "@type": "WebSite", "@id": `${site.base}/#website`, url: `${site.base}/`, name: site.t("brand.name"), inLanguage: "en-TZ",
  potentialAction: { "@type": "SearchAction", target: `${site.base}/search?q={search_term_string}`, "query-input": "required name=search_term_string" },
});

export const breadcrumbs = (site: Site, trail: { name: string; path: string }[]): Json => ({
  "@type": "BreadcrumbList",
  itemListElement: trail.map((t, i) => ({ "@type": "ListItem", position: i + 1, name: t.name, item: site.base + t.path })),
});

export const faqPage = (faqs: Faq[]): Json => ({
  "@type": "FAQPage",
  mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: plainText(f.answer) } })),
});

export const article = (site: Site, p: Post): Json => ({
  "@type": "Article", headline: p.title, description: p.meta_description, datePublished: p.published_at, dateModified: p.updated_at,
  mainEntityOfPage: `${site.base}/advice/${p.slug}`, inLanguage: "en",
  image: p.photo_id ? `${site.base}/media/${p.photo_id}` : `${site.base}/og/advice.jpg`,
  author: { "@type": "Organization", name: site.t("brand.name"), url: `${site.base}/about-us` },
  publisher: { "@type": "Organization", name: site.t("brand.name"), url: `${site.base}/` },
});

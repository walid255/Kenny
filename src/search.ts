import type { Hit } from "./views/public.tsx";
import { getFaqs, getLocations, getPages, getPosts, getRates } from "./db.ts";
import type { Env } from "./types.ts";
import { CURRENCIES, formatRate } from "./rates.ts";
import { formatDate, plainText } from "./util.ts";

const PATHS: Record<string, string> = {
  home: "/", "motor-insurance": "/services/motor-insurance", "currency-exchange": "/services/currency-exchange",
};
const pagePath = (slug: string) => PATHS[slug] ?? `/${slug}`;
const fold = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Words people type, including Swahili, mapped to the words used on the site. */
const SAME: Record<string, string> = {
  bima: "insurance", gari: "vehicle", car: "vehicle", ajali: "accident", crash: "accident", dola: "dollar", usd: "dollar",
  pesa: "money", fedha: "money", forex: "exchange", kubadilisha: "exchange", viwango: "rates", rate: "rates", stolen: "theft",
  address: "directions", location: "directions", mahali: "directions", open: "hours", simu: "phone",
};

function snippet(text: string, words: string[]) {
  const at = Math.max(0, Math.min(...words.map((w) => fold(text).indexOf(w)).filter((i) => i >= 0), text.length));
  const from = at === text.length ? 0 : Math.max(0, text.lastIndexOf(" ", Math.max(0, at - 60)) + 1);
  const cut = text.slice(from, from + 170);
  return `${from > 0 ? "..." : ""}${from + 170 < text.length ? `${cut.slice(0, cut.lastIndexOf(" "))}...` : cut}`;
}

export async function search(env: Env, ctx: { waitUntil(p: Promise<unknown>): void }, q: string): Promise<Hit[]> {
  const words = [...new Set(fold(q).split(/[^a-z0-9]+/).filter((w) => w.length > 1))].slice(0, 8);
  if (!words.length) return [];
  const [pages, faqs, posts, places, view] = await Promise.all([
    getPages(env.DB), getFaqs(env.DB), getPosts(env.DB), getLocations(env.DB), getRates(env, ctx),
  ]);
  const docs: (Hit & { full: string })[] = [
    ...view.rates.map((r) => ({ title: `${CURRENCIES[r.code]} (${r.code}) to shillings`, path: "/services/currency-exchange#rates", kind: "Exchange rate", text: `Buying ${formatRate(r.buy)}, selling ${formatRate(r.sell)}, Bank of Tanzania, ${formatDate(r.trade_date)}`, full: `${r.code} ${CURRENCIES[r.code]} exchange rates` })),
    ...pages.map((p) => ({ title: p.title, path: pagePath(p.slug), kind: "Page", text: "", full: `${p.intro} ${plainText(p.body)}` })),
    ...posts.map((p) => ({ title: p.title, path: `/advice/${p.slug}`, kind: "Advice", text: "", full: `${p.excerpt} ${plainText(p.body)}` })),
    ...faqs.map((f) => ({ title: f.question, path: `/faq#q${f.id}`, kind: "FAQ", text: "", full: plainText(f.answer) })),
    ...places.map((l) => ({ title: l.name, path: `/contacts#${l.slug}`, kind: "Address", text: "", full: `${l.place}. ${l.directions} ${l.hours.replace(/\n/g, ", ")}` })),
  ];
  return docs.map((d) => {
    const title = fold(d.title), full = fold(d.full);
    let score = 0;
    for (const w of words) {
      const forms = SAME[w] ? [w, SAME[w]] : [w];
      const best = Math.max(...forms.map((f) => (new RegExp(`\\b${f}`).test(title) ? 6 : 0) + Math.min(full.split(f).length - 1, 4)));
      if (best === 0) return { d, score: 0 };
      score += best;
    }
    return { d, score };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 20)
    .map(({ d }) => ({ title: d.title, path: d.path, kind: d.kind, text: d.text || snippet(d.full, words) }));
}

import type { Env, Rate } from "./types.ts";

export const BOT_URL = "https://www.bot.go.tz/ExchangeRate/excRates";

/** Codes exactly as the Bank of Tanzania prints them. Anything not listed here is left off the site. */
export const CURRENCIES: Record<string, string> = {
  USD: "US dollar", EUR: "Euro", GBP: "British pound", KES: "Kenyan shilling", UGX: "Ugandan shilling",
  RWF: "Rwandan franc", BIF: "Burundian franc", ZAR: "South African rand", AED: "UAE dirham",
  CNY: "Chinese yuan", INR: "Indian rupee", SAR: "Saudi riyal", CHF: "Swiss franc", CAD: "Canadian dollar",
  AUD: "Australian dollar", JPY: "Japanese yen", SEK: "Swedish krona", NOK: "Norwegian krone",
  DKK: "Danish krone", NZD: "New Zealand dollar", SGD: "Singapore dollar", HKD: "Hong Kong dollar",
  MYR: "Malaysian ringgit", KRW: "South Korean won", PKR: "Pakistani rupee", QAR: "Qatari riyal",
  KWD: "Kuwaiti dinar", TRY: "Turkish lira", BWP: "Botswana pula", NAD: "Namibian dollar",
  MWK: "Malawian kwacha", ZMW: "Zambian kwacha", ZMK: "Zambian kwacha", MZN: "Mozambican metical",
  MZM: "Mozambican metical",
};
const ORDER = Object.keys(CURRENCIES);
export const MAIN_CODES = ["USD", "EUR", "GBP", "KES", "AED", "CNY"];

export type ParsedRate = Omit<Rate, "fetched_at">;

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Reads "01-Jan-27", "1-January-2027", "01/01/2027" and "2027-01-01" as an ISO date. */
export function parseTradeDate(text: string): string | null {
  const t = text.trim();
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const m = t.match(/^(\d{1,2})[-\/ ]([A-Za-z]{3,9}|\d{1,2})[-\/ ](\d{4}|\d{2})$/);
  if (!m) return null;
  const month = /^\d/.test(m[2]) ? Number(m[2]) : MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1;
  const day = Number(m[1]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const year = m[3].length === 2 ? `20${m[3]}` : m[3];
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

const cellText = (html: string) =>
  html.replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/\s+/g, " ").trim();

/**
 * Reads the indicative rates table. Each row holds: number, currency code, buying, selling, mean, trade date.
 * A row is only accepted when its own numbers agree with each other, so a changed
 * page layout gives no rates at all instead of wrong ones.
 */
export function parseBotTable(html: string): ParsedRate[] {
  const found = new Map<string, ParsedRate>();
  for (const [, row] of html.matchAll(/<tr\b[^>]*>([\s\S]*?)(?=<tr\b|<\/tr>|<\/table>)/gi)) {
    const cells = [...row.matchAll(/<td\b[^>]*>([\s\S]*?)(?=<td\b|<\/td>|$)/gi)].map((m) => cellText(m[1]));
    const at = cells.findIndex((c) => /^[A-Z]{3}$/.test(c));
    if (at < 0 || !CURRENCIES[cells[at]]) continue;
    const [buy, sell, mean] = cells.slice(at + 1, at + 4).map((c) => (/^[\d,]+(\.\d+)?$/.test(c) ? Number(c.replace(/,/g, "")) : NaN));
    const trade_date = parseTradeDate(cells[at + 4] ?? "");
    if (!trade_date || !(buy > 0) || !(sell >= buy) || !(mean > 0)) continue;
    if (Math.abs((buy + sell) / 2 - mean) > mean * 0.005 || sell > buy * 1.1) continue;
    found.set(cells[at], { code: cells[at], buy, sell, mean, trade_date });
  }
  return [...found.values()];
}

/** Gets today's table from the Bank of Tanzania and stores it. Older stored rates stay in place on any failure. */
export async function refreshRates(env: Env): Promise<{ ok: boolean; message: string }> {
  const now = new Date().toISOString();
  let result: { ok: boolean; message: string };
  try {
    const res = await fetch(env.RATES_URL ?? BOT_URL, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; exchange-rate-reader)", Accept: "text/html" },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`Bank of Tanzania answered with status ${res.status}`);
    const rates = parseBotTable(await res.text());
    if (!rates.some((r) => r.code === "USD")) throw new Error("The rates table was missing or has changed its layout");
    await env.DB.batch(
      rates.map((r) =>
        env.DB.prepare(
          `INSERT INTO rates (code, buy, sell, mean, trade_date, fetched_at) VALUES (?1,?2,?3,?4,?5,?6)
           ON CONFLICT(code) DO UPDATE SET buy=?2, sell=?3, mean=?4, trade_date=?5, fetched_at=?6
           WHERE excluded.trade_date >= rates.trade_date`,
        ).bind(r.code, r.buy, r.sell, r.mean, r.trade_date, now),
      ),
    );
    result = { ok: true, message: `Read ${rates.length} currencies dated ${rates.find((r) => r.code === "USD")!.trade_date}` };
  } catch (e) {
    result = { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
  await env.DB.prepare(
    "INSERT INTO settings (key, value) VALUES ('_rates_check', ?1) ON CONFLICT(key) DO UPDATE SET value=?1",
  ).bind(JSON.stringify({ at: now, ...result })).run();
  return result;
}

/** Newest table only: a currency the Bank has stopped quoting drops off instead of showing an old figure. */
export function currentRates(rows: Rate[]): Rate[] {
  const newest = rows.reduce((d, r) => (r.trade_date > d ? r.trade_date : d), "");
  return rows.filter((r) => r.trade_date === newest && CURRENCIES[r.code])
    .sort((a, b) => ORDER.indexOf(a.code) - ORDER.indexOf(b.code));
}

export const formatRate = (n: number) =>
  n.toLocaleString("en-GB", { minimumFractionDigits: n < 10 ? 4 : 2, maximumFractionDigits: n < 10 ? 4 : 2 });

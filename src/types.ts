export type Env = {
  DB: D1Database;
  ASSETS: Fetcher;
  VERSION?: { id: string };
  SETUP_KEY?: string;
  /** Only for tests: reads the rates table from another address. */
  RATES_URL?: string;
};

export type Settings = Record<string, string>;

export type Page = {
  slug: string; title: string; intro: string; body: string;
  meta_title: string; meta_description: string; photo_id: string | null; updated_at: string;
};
export type Faq = { id: number; question: string; answer: string; category: string; position: number; published: number };
export type Post = {
  id: number; slug: string; title: string; excerpt: string; body: string;
  meta_title: string; meta_description: string; photo_id: string | null;
  status: "draft" | "published"; published_at: string | null; updated_at: string;
};
export type Location = {
  id: number; slug: string; name: string; business: "insurance" | "exchange" | "both"; place: string;
  directions: string; hours: string; phone: string; map_url: string; photo_id: string | null; position: number;
};
export type Media = { id: string; alt: string; mime: string; width: number; height: number; bytes: number; created_at: string };
export type Rate = { code: string; buy: number; sell: number; mean: number; trade_date: string; fetched_at: string };
export type CounterRate = { code: string; buy: number; sell: number; updated_at: string };
export type Enquiry = {
  id: number; topic: string; name: string; phone: string; email: string; plate: string; message: string;
  source: string; status: "new" | "done"; created_at: string;
};
export type Subscriber = { email: string; token: string; source: string; created_at: string; unsubscribed_at: string | null };
export type User = { id: number; email: string; name: string; role: "owner" | "editor"; created_at: string };

import type { Texts } from "./texts.ts";

/** Everything the shared page frame needs. */
export type Site = {
  settings: Settings;
  t: Texts;
  base: string;
  path: string;
  version: string;
  noindex: boolean;
  helpFaqs: Faq[];
  media: Map<string, Media>;
};

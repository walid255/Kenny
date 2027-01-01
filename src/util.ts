import { Marked } from "marked";

const TZ = "Africa/Dar_es_Salaam";

export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: TZ }).format(new Date(iso));

export const formatDateTime = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(new Date(iso));

/** Calendar day in Dar es Salaam, as YYYY-MM-DD. */
export const localDay = (d: Date | string = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(d));

export const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export const slugify = (s: string) =>
  s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "");

const safeHref = (href: string) => /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(href.trim());

const md = new Marked({
  gfm: true,
  renderer: {
    // Editors write text, not markup, so raw HTML is shown as typed.
    html: ({ text }) => escapeHtml(text),
    // The page title is the only h1. Body headings start at h2.
    heading({ tokens, depth }) {
      const level = Math.min(Math.max(depth, 2), 4);
      const inner = this.parser.parseInline(tokens);
      return `<h${level} id="${slugify(inner.replace(/<[^>]*>/g, ""))}">${inner}</h${level}>\n`;
    },
    link({ href, title, tokens }) {
      const inner = this.parser.parseInline(tokens);
      if (!safeHref(href)) return inner;
      const external = /^https?:/i.test(href);
      return `<a href="${escapeHtml(href)}"${title ? ` title="${escapeHtml(title)}"` : ""}${external ? ' rel="noopener" target="_blank"' : ""}>${inner}${external ? '<span class="sr"> (opens in a new tab)</span>' : ""}</a>`;
    },
    image: ({ href, text }) =>
      /^\/media\/[\w-]+$/.test(href) ? `<img src="${href}" alt="${escapeHtml(text)}" loading="lazy" decoding="async">` : "",
  },
});

export const markdown = (src: string) => md.parse(src, { async: false }) as string;

/** Plain text of a markdown body, for search and structured data. */
export const plainText = (src: string) =>
  src.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/^[#>\-*\s\d.]+(?=\S)/gm, "")
    .replace(/[*_`|]/g, "").replace(/\s+/g, " ").trim();

export const digits = (s: string) => s.replace(/[^\d]/g, "");

/** Tanzanian numbers typed as 07xx become 2557xx, which is what WhatsApp and tel links need. */
export const intlPhone = (s: string) => {
  const d = digits(s);
  return d.length === 10 && d.startsWith("0") ? `255${d.slice(1)}` : d;
};

export const isEmail = (s: string) => s.length <= 254 && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(s);

const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const randomId = (bytes = 16) => hex(crypto.getRandomValues(new Uint8Array(bytes)));
export const sha256 = async (s: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));

/** Tanzanian bike, car and trailer plates such as T 123 ABC and MC 123 ABC. Used to tidy, never to reject. */
export const tidyPlate = (s: string) => {
  const t = s.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
  const m = t.match(/^([A-Z]{1,2})(\d{3})([A-Z]{3})$/);
  return m ? `${m[1]} ${m[2]} ${m[3]}` : t;
};

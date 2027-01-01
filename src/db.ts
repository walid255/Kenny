import type { CounterRate, Env, Faq, Location, Media, Page, Post, Rate, Settings } from "./types.ts";
import { currentRates, refreshRates } from "./rates.ts";
import { withinLimit } from "./auth.ts";
import { localDay } from "./util.ts";
import * as seed from "./seed.ts";

/** Add a new entry to change the database later. Never edit an entry that has already been deployed. */
const MIGRATIONS: string[][] = [
  [
    `CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
    `CREATE TABLE pages (slug TEXT PRIMARY KEY, title TEXT NOT NULL, intro TEXT NOT NULL, body TEXT NOT NULL,
      meta_title TEXT NOT NULL, meta_description TEXT NOT NULL, photo_id TEXT, updated_at TEXT NOT NULL)`,
    `CREATE TABLE faqs (id INTEGER PRIMARY KEY, question TEXT NOT NULL, answer TEXT NOT NULL, category TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0, published INTEGER NOT NULL DEFAULT 1)`,
    `CREATE TABLE posts (id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL, excerpt TEXT NOT NULL,
      body TEXT NOT NULL, meta_title TEXT NOT NULL, meta_description TEXT NOT NULL, photo_id TEXT,
      status TEXT NOT NULL DEFAULT 'draft', published_at TEXT, updated_at TEXT NOT NULL)`,
    `CREATE TABLE locations (id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, business TEXT NOT NULL,
      place TEXT NOT NULL, directions TEXT NOT NULL, hours TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '',
      map_url TEXT NOT NULL DEFAULT '', photo_id TEXT, position INTEGER NOT NULL DEFAULT 0)`,
    `CREATE TABLE media (id TEXT PRIMARY KEY, alt TEXT NOT NULL, mime TEXT NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL,
      bytes INTEGER NOT NULL, created_at TEXT NOT NULL)`,
    `CREATE TABLE media_files (media_id TEXT NOT NULL, size TEXT NOT NULL, data BLOB NOT NULL, PRIMARY KEY (media_id, size))`,
    `CREATE TABLE rates (code TEXT PRIMARY KEY, buy REAL NOT NULL, sell REAL NOT NULL, mean REAL NOT NULL,
      trade_date TEXT NOT NULL, fetched_at TEXT NOT NULL)`,
    `CREATE TABLE counter_rates (code TEXT PRIMARY KEY, buy REAL NOT NULL, sell REAL NOT NULL, updated_at TEXT NOT NULL)`,
    `CREATE TABLE enquiries (id INTEGER PRIMARY KEY, topic TEXT NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL,
      plate TEXT NOT NULL, message TEXT NOT NULL, source TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', created_at TEXT NOT NULL)`,
    `CREATE TABLE subscribers (email TEXT PRIMARY KEY, token TEXT NOT NULL UNIQUE, source TEXT NOT NULL, created_at TEXT NOT NULL, unsubscribed_at TEXT)`,
    `CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, pass_hash TEXT NOT NULL,
      role TEXT NOT NULL, created_at TEXT NOT NULL)`,
    `CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires_at TEXT NOT NULL)`,
    `CREATE TABLE throttle (key TEXT PRIMARY KEY, count INTEGER NOT NULL, reset_at INTEGER NOT NULL)`,
  ],
  [], // The BK Investment name. See renameStatements.
];

/** Brings text that nobody has edited up to date in a database made before the site was named BK Investment. */
function renameStatements(db: D1Database) {
  return [
    ...seed.pages.map((p) => db.prepare("UPDATE pages SET title=?,intro=?,body=?,meta_title=?,meta_description=? WHERE slug=? AND updated_at=?").bind(p.title, p.intro, p.body, p.meta_title, p.meta_description, p.slug, seed.SEED_DATE)),
    ...seed.posts.map((p) => db.prepare("UPDATE posts SET meta_title=?,meta_description=? WHERE slug=? AND updated_at=?").bind(p.meta_title, p.meta_description, p.slug, seed.SEED_DATE)),
    db.prepare("UPDATE locations SET directions=? WHERE directions=?").bind(seed.locations[0].directions, "Right next to GSM. Both counters share the same address."),
    ...seed.faqs.filter(([, q]) => q === "Where exactly are you?").map(([, q, a]) => db.prepare("UPDATE faqs SET answer=? WHERE question=? AND answer LIKE '%right next to GSM%'").bind(a, q)),
  ];
}

function seedStatements(db: D1Database) {
  const at = seed.SEED_DATE;
  return [
    ...seed.pages.map((p) =>
      db.prepare("INSERT INTO pages (slug,title,intro,body,meta_title,meta_description,updated_at) VALUES (?,?,?,?,?,?,?)")
        .bind(p.slug, p.title, p.intro, p.body, p.meta_title, p.meta_description, at)),
    ...seed.faqs.map(([category, q, a], i) =>
      db.prepare("INSERT INTO faqs (question,answer,category,position) VALUES (?,?,?,?)").bind(q, a, category, (i + 1) * 10)),
    ...seed.posts.map((p) =>
      db.prepare("INSERT INTO posts (slug,title,excerpt,body,meta_title,meta_description,status,published_at,updated_at) VALUES (?,?,?,?,?,?,'published',?,?)")
        .bind(p.slug, p.title, p.excerpt, p.body, p.meta_title, p.meta_description, at, at)),
    ...seed.locations.map((l) =>
      db.prepare("INSERT INTO locations (slug,name,business,place,directions,position) VALUES (?,?,?,?,?,?)")
        .bind(l.slug, l.name, l.business, l.place, l.directions, l.position)),
    ...seed.firstRates.map(([code, buy, sell, mean]) =>
      db.prepare("INSERT INTO rates VALUES (?,?,?,?,'2027-01-01','2027-01-01T06:02:00.000Z')").bind(code, buy, sell, mean)),
  ];
}

async function migrate(db: D1Database) {
  await db.prepare("CREATE TABLE IF NOT EXISTS schema_steps (step INTEGER PRIMARY KEY)").run();
  const done = (await db.prepare("SELECT COUNT(*) AS n FROM schema_steps").first<{ n: number }>())!.n;
  for (let step = done; step < MIGRATIONS.length; step++) {
    try {
      // A batch is one transaction. Claiming the step first makes a second visitor's attempt fail as a whole.
      await db.batch([
        db.prepare("INSERT INTO schema_steps (step) VALUES (?)").bind(step),
        ...MIGRATIONS[step].map((sql) => db.prepare(sql.replace(/\s+/g, " "))),
        ...(step === 0 ? seedStatements(db) : []),
        ...(step === 1 ? renameStatements(db) : []),
      ]);
    } catch (e) {
      const claimed = await db.prepare("SELECT 1 FROM schema_steps WHERE step = ?").bind(step).first();
      if (!claimed) throw e;
    }
  }
}

let ready: Promise<void> | null = null;
export const ensureSchema = (db: D1Database) =>
  (ready ??= migrate(db).catch((e) => { ready = null; throw e; }));

const all = async <T>(q: D1PreparedStatement) => (await q.all<T>()).results;

export async function getSettings(db: D1Database): Promise<Settings> {
  return Object.fromEntries((await all<{ key: string; value: string }>(db.prepare("SELECT key, value FROM settings"))).map((r) => [r.key, r.value]));
}
export const getPage = (db: D1Database, slug: string) => db.prepare("SELECT * FROM pages WHERE slug = ?").bind(slug).first<Page>();
export const getPages = (db: D1Database) => all<Page>(db.prepare("SELECT * FROM pages ORDER BY rowid"));
export const getFaqs = (db: D1Database) => all<Faq>(db.prepare("SELECT * FROM faqs WHERE published = 1 ORDER BY position, id"));
export const getPosts = (db: D1Database) =>
  all<Post>(db.prepare("SELECT * FROM posts WHERE status = 'published' ORDER BY published_at DESC, id"));
export const getPost = (db: D1Database, slug: string) =>
  db.prepare("SELECT * FROM posts WHERE slug = ? AND status = 'published'").bind(slug).first<Post>();
export const getLocations = (db: D1Database) => all<Location>(db.prepare("SELECT * FROM locations ORDER BY position, id"));
export const getMedia = (db: D1Database) => all<Media>(db.prepare("SELECT * FROM media ORDER BY created_at DESC"));

export type RatesView = { rates: Rate[]; counter: Map<string, CounterRate>; tradeDate: string; checkedAt: string };

/** Stored rates right away, with a fresh check in the background when the last one is over an hour old. */
export async function getRates(env: Env, ctx: { waitUntil(p: Promise<unknown>): void }): Promise<RatesView> {
  const [rows, counterRows, check] = await Promise.all([
    all<Rate>(env.DB.prepare("SELECT * FROM rates")),
    all<CounterRate>(env.DB.prepare("SELECT * FROM counter_rates")),
    env.DB.prepare("SELECT value FROM settings WHERE key = '_rates_check'").first<{ value: string }>(),
  ]);
  const last = check ? (JSON.parse(check.value) as { at: string }) : null;
  if (!last || Date.now() - Date.parse(last.at) > 3600_000) {
    ctx.waitUntil(withinLimit(env.DB, "rates-refresh", 1, 5).then((first) => (first ? refreshRates(env) : undefined)));
  }
  const rates = currentRates(rows);
  const today = localDay();
  return {
    rates,
    // Counter rates are shown only on the day they were entered, so an old price never looks current.
    counter: new Map(counterRows.filter((r) => localDay(r.updated_at) === today).map((r) => [r.code, r])),
    tradeDate: rates[0]?.trade_date ?? "",
    checkedAt: rates[0]?.fetched_at ?? "",
  };
}
